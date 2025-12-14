import csv
from datetime import datetime

def _ts():
    return datetime.now().strftime("%H:%M:%S")

def log(msg, logger=None):
    line = f"[{_ts()}] {msg}"
    if logger:
        try:
            logger(line)
            return
        except Exception:
            pass
    print(line)

def clear_congress_graph(tx, logger=None):
    tx.run("MATCH (p:Person) DETACH DELETE p")
    tx.run("MATCH (s:State) DETACH DELETE s")
    tx.run("MATCH (party:Party) DETACH DELETE party")
    log("Baza danych wyczyszczona (Person/State/Party).", logger)

def import_nodes(driver, file_path="Data/nodes.csv", logger=None):
    log("Wczytywanie pliku nodes.csv...", logger)
    with driver.session() as session:
        session.execute_write(clear_congress_graph, logger)
        with open(file_path, "r", encoding="utf-8") as f:
            next(f)
            rows = list(csv.reader(f))
        session.execute_write(create_person_nodes, rows, logger)
        session.execute_write(create_state_nodes, rows, logger)
        session.execute_write(create_person_state_edges, rows, logger)
        session.execute_write(create_party_nodes, rows, logger)
        session.execute_write(create_person_party_edges, rows, logger)
    log("Import nodes zakończony.", logger)

def import_edges(driver, filepath="Data/edges.csv", logger=None):
    log("Wczytywanie pliku edges.csv...", logger)
    with driver.session() as session:
        with open(filepath, "r", encoding="utf-8") as f:
            next(f)
            reader = csv.reader(f)
            edges_count = 0
            for edges_count, (src, dst, weight) in enumerate(reader, start=1):
                session.run(
                    """
                    MATCH (a:Person {username: $src})
                    MATCH (b:Person {username: $dst})
                    MERGE (a)-[r:INTERACTS_WITH]->(b)
                    SET r.weight = toFloat($weight)
                    """,
                    src=src, dst=dst, weight=weight
                )
    log(f"Zaimportowano {edges_count} krawędzi.", logger)


def create_person_nodes(tx, rows, logger=None):
    log("Tworzenie węzłów Person...", logger)
    nodes_count = 0
    for nodes_count, (username, party, state) in enumerate(rows, start=1):
        tx.run(
            """
            MERGE (p:Person {username: $username})
            SET p.party = $party,
                p.state = $state
            """,
            username=username,
            party=party,
            state=state,
        )
    log(f"Utworzono {nodes_count} węzłów Person.", logger)


def create_state_nodes(tx, rows, logger=None):
    log("Tworzenie węzłów State...", logger)
    nodes_count = 0
    for nodes_count, (_, _, state) in enumerate(rows, start=1):
        tx.run("MERGE (s:State {code: $code})", code=state)
    log(f"Utworzono {nodes_count} węzłów State.", logger)


def create_person_state_edges(tx, rows, logger=None):
    log("Tworzenie krawędzi Person → State...", logger)
    edges_count = 0
    for edges_count, (username, _, state) in enumerate(rows, start=1):
        tx.run(
            """
            MATCH (p:Person {username: $username})
            MATCH (s:State  {code: $state})
            MERGE (p)-[:REPRESENTS]->(s)
            """,
            username=username,
            state=state,
        )
    log(f"Utworzono {edges_count} krawędzi Person → State.", logger)


def create_party_nodes(tx, rows, logger=None):
    log("Tworzenie węzłów Party...", logger)
    nodes_count = 0
    party_names = {"D": "Democrat", "R": "Republican"}
    for nodes_count, (_, party, _) in enumerate(rows, start=1):
        tx.run(
            """
            MERGE (party:Party {code: $code})
            SET party.name = $name
            """,
            code=party,
            name=party_names.get(party, party),
        )
    log(f"Utworzono {nodes_count} węzłów Party.", logger)


def create_person_party_edges(tx, rows, logger=None):
    log("Tworzenie krawędzi Person → Party...", logger)
    edges_count = 0
    for edges_count, (username, party, _) in enumerate(rows, start=1):
        tx.run(
            """
            MATCH (p:Person {username: $username})
            MATCH (party:Party {code: $party})
            MERGE (p)-[:BELONGS_TO]->(party)
            """,
            username=username,
            party=party,
        )
    log(f"Utworzono {edges_count} krawędzi Person → Party.", logger)


def clear_congress_graph(tx, logger=None):
    tx.run("MATCH (p:Person) DETACH DELETE p")
    tx.run("MATCH (s:State) DETACH DELETE s")
    tx.run("MATCH (party:Party) DETACH DELETE party")
    log("Baza danych wyczyszczona (Person/State/Party).", logger)


if __name__ == "__main__":
    import_nodes()
    import_edges()
    print("🎉 Operacja zakonczona!")

