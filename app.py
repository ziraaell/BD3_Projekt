from flask import Flask, jsonify, render_template, request, Response, stream_with_context
from neo4j import GraphDatabase
from dotenv import load_dotenv
import os
import importer
from datetime import datetime
import threading, queue, json, uuid

load_dotenv()
uploads_logs = {} 

URI = os.getenv("ENV_URI")
USER = os.getenv("ENV_USER")
PASSWORD = os.getenv("ENV_PASSWORD")

driver = GraphDatabase.driver(URI, auth=(USER, PASSWORD))
app = Flask(__name__)


def run_cypher(query: str, **params):
    with driver.session() as s:
        return list(s.run(query, **params))

def _node_obj(username, attrs=None):
    return {"data": {"id": username, "label": username, **(attrs or {})}}

def _edge_obj(src, dst, weight=None):
    return {"data": {"id": f"{src}->{dst}", "source": src, "target": dst, "weight": weight}}

@app.route("/api/upload/logs/<upload_id>")
def stream_upload_logs(upload_id):
    q = uploads_logs.get(upload_id)
    if not q:
        return jsonify({"error": "upload not found"}), 404

    def gen():
        while True:
            item = q.get()
            if item == "__DONE__":
                yield f"data: {json.dumps({'type':'done'})}\n\n"
                break
            yield f"data: {json.dumps({'type':'log','msg': item})}\n\n"

        uploads_logs.pop(upload_id, None)

    return Response(stream_with_context(gen()), content_type="text/event-stream")

def run_import_background(upload_id, nodes_path, edges_path):
    q = uploads_logs.get(upload_id)
    if not q:
        return

    def push(line: str):
        try:
            q.put(line)
        except Exception:
            pass

    try:
        push(f"[{datetime.now().strftime('%H:%M:%S')}] Start importu...")
        try:
            run_cypher("MATCH (p:Person) DETACH DELETE p")
            run_cypher("MATCH (s:State) DETACH DELETE s")
            run_cypher("MATCH (party:Party) DETACH DELETE party")
            push(f"[{datetime.now().strftime('%H:%M:%S')}] Baza wyczyszczona przed importem.")
        except Exception as e:
            push(f"[{datetime.now().strftime('%H:%M:%S')}] Błąd czyszczenia bazy: {e}")
            q.put("__DONE__")
            return

        if nodes_path:
            importer.import_nodes(driver=driver, file_path=nodes_path, logger=push)
        if edges_path:
            importer.import_edges(driver=driver, filepath=edges_path, logger=push)

        push(f"[{datetime.now().strftime('%H:%M:%S')}] Import zakończony ✅")

    except Exception as e:
        push(f"[{datetime.now().strftime('%H:%M:%S')}] Błąd importu: {e}")
    finally:
        q.put("__DONE__")

def records_to_graph(records):
    nodes = {}
    edges = []
    for r in records:
        src = r.get("src"); dst = r.get("dst")
        if not src or not dst:
            continue
        if src not in nodes:
            nodes[src] = _node_obj(src, {
                "party": r.get("src_party"),
                "state": r.get("src_state"),
            })
        if dst not in nodes:
            nodes[dst] = _node_obj(dst, {
                "party": r.get("dst_party"),
                "state": r.get("dst_state"),
            })
        edges.append(_edge_obj(src, dst, r.get("weight")))
    return list(nodes.values()), edges


GRAPH_QUERY = """
MATCH (p:Person)-[r:INTERACTS_WITH]->(q:Person)
OPTIONAL MATCH (p)-[:BELONGS_TO]->(pp:Party)
OPTIONAL MATCH (q)-[:BELONGS_TO]->(qp:Party)
RETURN p.username AS src,
       q.username AS dst,
       r.weight   AS weight,
       pp.code    AS src_party,
       qp.code    AS dst_party,
       p.state    AS src_state,
       q.state    AS dst_state
LIMIT $limit
"""

def get_graph(limit=300):
    recs = run_cypher(GRAPH_QUERY, limit=limit)
    return records_to_graph(recs)

def get_ego_graph(username, depth=1):
    q = """
    MATCH (p:Person {username: $username})
    CALL apoc.path.subgraphAll(p, { maxLevel: $depth, relationshipFilter: "INTERACTS_WITH>" })
    YIELD nodes, relationships
    RETURN nodes, relationships
    """
    rows = run_cypher(q, username=username, depth=depth)
    if not rows:
        return [], []
    nodes_map = {}
    for n in rows[0]["nodes"]:
        uname = n.get("username")
        if not uname: continue
        nodes_map[uname] = _node_obj(uname, {"party": n.get("party"), "state": n.get("state")})
    edges = []
    for r in rows[0]["relationships"]:
        src = r.start_node.get("username"); dst = r.end_node.get("username")
        if src and dst:
            edges.append(_edge_obj(src, dst, r.get("weight")))
    return list(nodes_map.values()), edges


def top_influencers(metric="count", limit=20):
    if metric == "weight":
        q = """
        MATCH (p:Person)<-[r:INTERACTS_WITH]-()
        RETURN p.username AS id, coalesce(sum(r.weight), 0.0) AS score
        ORDER BY score DESC
        LIMIT $limit
        """
    else:
        q = """
        MATCH (p:Person)<-[r:INTERACTS_WITH]-()
        RETURN p.username AS id, count(r) AS score
        ORDER BY score DESC
        LIMIT $limit
        """
    rows = run_cypher(q, limit=limit)
    return [{"id": r["id"], "score": r["score"]} for r in rows]


def analysis_summary():
    q = """
    MATCH (a:Person)-[r:INTERACTS_WITH]->(b:Person)
    RETURN
      sum(CASE WHEN a.party = b.party THEN 1 ELSE 0 END) AS intra_party_count,
      sum(CASE WHEN a.party <> b.party THEN 1 ELSE 0 END) AS inter_party_count,
      coalesce(sum(CASE WHEN a.party = b.party THEN r.weight ELSE 0 END), 0.0) AS intra_party_weight,
      coalesce(sum(CASE WHEN a.party <> b.party THEN r.weight ELSE 0 END), 0.0) AS inter_party_weight,
      sum(CASE WHEN a.state = b.state THEN 1 ELSE 0 END) AS intra_state_count,
      sum(CASE WHEN a.state <> b.state THEN 1 ELSE 0 END) AS inter_state_count,
      coalesce(sum(CASE WHEN a.state = b.state THEN r.weight ELSE 0 END), 0.0) AS intra_state_weight,
      coalesce(sum(CASE WHEN a.state <> b.state THEN r.weight ELSE 0 END), 0.0) AS inter_state_weight,
      count(r) AS total_edges
    """
    with driver.session() as s:
        rec = s.run(q).single()
        if not rec:
            return {}
        out = {k: rec[k] for k in rec.keys()}

        out["nodes_by_party"] = [{"party": r["party"], "count": r["count"]} for r in run_cypher("MATCH (p:Person) RETURN p.party AS party, count(*) AS count")]
        out["nodes_by_state"] = [{"state": r["state"], "count": r["count"]} for r in run_cypher("MATCH (p:Person) RETURN p.state AS state, count(*) AS count ORDER BY count DESC")]
        out["total_nodes"] = sum(p["count"] for p in out["nodes_by_party"]) if out.get("nodes_by_party") else 0
        return out

@app.route("/")
def index():
    return render_template("index.html")


@app.route("/api/graph")
def api_graph():
    limit = request.args.get("limit", default=300, type=int)
    nodes, edges = get_graph(limit=limit)
    return jsonify({"nodes": nodes, "edges": edges})


@app.route("/api/ego/<username>")
def api_ego(username):
    depth = request.args.get("depth", default=1, type=int)
    nodes, edges = get_ego_graph(username, depth=depth)
    return jsonify({"nodes": nodes, "edges": edges})


@app.route("/api/nodes")
def api_nodes():
    rows = run_cypher("MATCH (p:Person) RETURN p.username AS username ORDER BY p.username")
    return jsonify({"nodes": [r["username"] for r in rows]})


@app.route("/api/upload", methods=["POST"])
def api_upload():
    nodes_file = request.files.get("nodes")
    edges_file = request.files.get("edges")
    if not nodes_file and not edges_file:
        return jsonify({"error": "Nie wgrano żadnych plików."}), 400

    base = os.path.dirname(__file__)
    data_dir = os.path.join(base, "Data")
    os.makedirs(data_dir, exist_ok=True)

    p_nodes = None
    p_edges = None

    if nodes_file:
        p_nodes = os.path.join(data_dir, f"nodes_uploaded_{uuid.uuid4().hex}.csv")
        nodes_file.save(p_nodes)

    if edges_file:
        p_edges = os.path.join(data_dir, f"edges_uploaded_{uuid.uuid4().hex}.csv")
        edges_file.save(p_edges)

    upload_id = uuid.uuid4().hex
    uploads_logs[upload_id] = queue.Queue()

    t = threading.Thread(
        target=run_import_background,
        args=(upload_id, p_nodes, p_edges),
        daemon=True
    )
    t.start()

    return jsonify({"status": "ok", "upload_id": upload_id})



@app.route("/api/top_influencers")
def api_top():
    metric = request.args.get("metric", "count")
    limit = request.args.get("limit", default=20, type=int)
    return jsonify({"metric": metric, "limit": limit, "top": top_influencers(metric=metric, limit=limit)})


@app.route("/api/analysis")
def api_analysis():
    return jsonify(analysis_summary())


if __name__ == "__main__":
    app.run(debug=True)