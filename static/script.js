const STATE_NAMES = {
AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California",
CO: "Colorado", CT: "Connecticut", DE: "Delaware", FL: "Florida", GA: "Georgia",
HI: "Hawaii", ID: "Idaho", IL: "Illinois", IN: "Indiana", IA: "Iowa",
KS: "Kansas", KY: "Kentucky", LA: "Louisiana", ME: "Maine", MD: "Maryland",
MA: "Massachusetts", MI: "Michigan", MN: "Minnesota", MS: "Mississippi", MO: "Missouri",
MT: "Montana", NE: "Nebraska", NV: "Nevada", NH: "New Hampshire", NJ: "New Jersey",
NM: "New Mexico", NY: "New York", NC: "North Carolina", ND: "North Dakota", OH: "Ohio",
OK: "Oklahoma", OR: "Oregon", PA: "Pennsylvania", RI: "Rhode Island", SC: "South Carolina",
SD: "South Dakota", TN: "Tennessee", TX: "Texas", UT: "Utah", VT: "Vermont",
VA: "Virginia", WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming",
DC: "District of Columbia"
};

function normalizeStateCode(s) 
{
    if (!s) 
        return null;

    s = String(s).trim();

    if (s.length === 2) 
        return s.toUpperCase();

    const code = Object.keys(STATE_NAMES).find(k => STATE_NAMES[k].toLowerCase() === s.toLowerCase());
    return code || null;
    }

function nodeSize(ele) 
{
    const deg = ele.degree ? ele.degree() : 0;
    const min = 10, max = 30;
    return Math.max(min, Math.min(max, min + (deg || 0) * 0.7));
}

function edgeWidth(ele) 
{
    const w = parseFloat(ele.data("weight") || 1);
    const scaled = 0.6 + Math.log10((isFinite(w) ? w : 0) + 1) * 1.2;
    return Math.max(0.4, Math.min(4, scaled));
}

function edgeColor(ele) 
{
    const s = ele.source().data("party");
    const t = ele.target().data("party");

    if (!s || !t) 
        return "#777";
    return s === t ? "#3c6dd7" : "#d97b2e";
}

function edgeOpacity(ele) 
{
    const w = parseFloat(ele.data("weight") || 1);
    const scaled = 0.25 + Math.log10((isFinite(w) ? w : 0) + 1) * 0.18;
    return Math.max(0.25, Math.min(0.95, scaled));
}

let cy;

function initCy() 
{
    cy = cytoscape({
        container: document.getElementById("cy"),
        elements: [],
        layout: { name: "grid" },
        wheelSensitivity: 0.12,
        minZoom: 0.1,
        maxZoom: 20.0,
        style: [
        { 
            selector: "core", 
            style: { 
                "selection-box-color": "#7839CD", 
                "selection-box-border-color": "#7839CD", 
                "selection-box-opacity": 0.18 
            } 
        },
        { 
            selector: "node", 
            style: {
                "background-color": ele => {
                    const p = ele.data("party");
                    if (p === "D") return "#4f8ae2";
                    if (p === "R") return "#e05b5b";
                    return "#888888";
                },
                "label": "data(label)",
                "font-size": 7,
                "text-valign": "center",
                "text-halign": "center",
                "text-wrap": "wrap",
                "text-max-width": 60,
                "color": "#222",
                "width": nodeSize,
                "height": nodeSize,
                "overlay-padding": 2,
                "overlay-opacity": 0
            } 
        },
        { 
            selector: "node:selected", 
            style: { 
                "border-width": 3, 
                "border-color": "#111", 
                "shadow-blur": 12, 
                "shadow-color": "#000", 
                "shadow-opacity": 0.25, 
                "z-index-compare": "manual", 
                "z-index": 999 
            } 
        },
        { 
            selector: 
            "edge", style: 
            { 
                "width": edgeWidth, 
                "line-color": edgeColor, 
                "curve-style": "haystack", 
                "opacity": edgeOpacity, 
                "events": "no" 
            } 
        },
        { 
            selector: "edge:selected", 
            style: 
            { 
                "width": ele => edgeWidth(ele) + 1, 
                "opacity": 1, 
                "line-color": "#333" 
            } 
        },
        { 
            selector: ".faded", 
            style: 
            { 
                "opacity": 0.08 
            } 
        },
        { 
            selector: ".highlighted", 
            style: 
            { 
                "opacity": 1 
            } 
        },
        { 
            selector: ".top-influencer", 
            style: { 
                "background-color": "#ffd54f", 
                "width": 28, 
                "height": 28, 
                "border-width": 3, 
                "border-color": "#6b4b00", 
                "shadow-blur": 15, 
                "shadow-color": "#000", 
                "shadow-opacity": 0.4, 
                "z-index-compare": "manual", 
                "z-index": 999 
            } 
        }
        ]
    });

    cy.on("mouseover", "node", e => e.target.addClass("highlighted"));
    cy.on("mouseout", "node", e => e.target.removeClass("highlighted"));

    cy.on("tap", "node", evt => {
        const node = evt.target;
        const nb = node.closedNeighborhood();
        cy.batch(() => {
        cy.elements().addClass("faded");
        nb.removeClass("faded");
        });
        cy.animate({ center: { eles: nb }, duration: 300, easing: "ease-in-out" });
    });

    cy.on("tap", evt => {
        if (evt.target === cy) {
        cy.elements().removeClass("faded");
        fitAll();
        }
    });

    window.addEventListener("resize", fitAll);
}

function showLoader() 
{ 
    const L = document.getElementById("loader"); 
    if (L) 
        L.style.display = "flex"; 
}

function hideLoader() 
{ 
    const L = document.getElementById("loader"); 
    if (L) 
        L.style.display = "none"; 
}

function fitAll() 
{
    if (!cy) 
        return;

    cy.resize();
    const eles = cy.elements();

    if (!eles.length) 
        return;

    const bb = eles.boundingBox();

    const graphCenter = { 
        x: (bb.x1 + bb.x2) / 2, 
        y: (bb.y1 + bb.y2) / 2 
    };
    const viewCenter = { 
        x: cy.width() / 2,
        y: cy.height() / 2 
    };
    cy.zoom(1);
    cy.pan({ x: viewCenter.x - graphCenter.x, y: viewCenter.y - graphCenter.y });
}

function applyFilters() 
{
    const party = (document.getElementById("party-filter") || {}).value || "ALL";
    const state = (document.getElementById("state-filter") || {}).value || "ALL";

    if (!cy) 
        return;

    cy.batch(() => {
        cy.nodes().forEach(node => {
        const nodeParty = node.data("party") || null;
        const nodeState = normalizeStateCode(node.data("state") || null);
        let show = true;
        if (party !== "ALL" && nodeParty !== party) 
            show = false;
        if (state !== "ALL" && nodeState !== state) 
            show = false;
        if (show) 
            node.removeClass("faded"); 
        else 
            node.addClass("faded");
        });
        cy.edges().forEach(edge => {

        const s = edge.source(), t = edge.target();
        if (s.hasClass("faded") || t.hasClass("faded")) 
            edge.addClass("faded"); 
        else 
            edge.removeClass("faded");
        });
    });
}

function addEdgesInChunks(allEdges, chunkSize = 2000, delay = 30, onDone) 
{
    let i = 0;
    const next = () => {
        const chunk = allEdges.slice(i, i + chunkSize);
        if (chunk.length) 
        {
        cy.batch(() => cy.add(chunk));
        i += chunk.length;
        setTimeout(next, delay);
        } 
        else if (onDone) 
            onDone();
    };
    next();
    }

    function populateStateSelect(nodes) {
    const stateSelect = document.getElementById("state-filter");
    if (!stateSelect) 
        return;

    const prev = stateSelect.value || "ALL";
    const set = new Set();
    (nodes || []).forEach(n => {
        const c = normalizeStateCode(n && n.data && n.data.state);
        if (c) 
            set.add(c);
    });

    const arr = Array.from(set).sort();
    stateSelect.innerHTML = "";

    const optAll = document.createElement("option"); optAll.value = "ALL"; optAll.textContent = "Wszyscy"; stateSelect.appendChild(optAll);
    arr.forEach(code => { const o = document.createElement("option"); o.value = code; o.textContent = STATE_NAMES[code] || code; stateSelect.appendChild(o); });
    stateSelect.value = set.has(prev) ? prev : "ALL";
    }

    function populateUsernameList() {
    fetch("/api/nodes").then(r => r.ok ? r.json() : null).then(j => {
        const list = document.getElementById("username-list");
        if (!list || !j) 
            return;
        list.innerHTML = "";
        (j.nodes || []).forEach(u => { const opt = document.createElement("option"); opt.value = u; list.appendChild(opt); });
    }).catch(()=>{});
    }

    function hideCenterLegendAndNode() {
    const centerLegend = document.querySelector(".graph-legend .legend-item.center");
    if (centerLegend) { 
        centerLegend.classList.remove("visible"); 
        centerLegend.style.display = "none"; 
    }
    if (cy && cy.elements)
        cy.elements().removeClass("center");
    }

    function showCenterLegend() {
    const centerLegend = document.querySelector(".graph-legend .legend-item.center");

    if (centerLegend) { 
        centerLegend.classList.add("visible"); 
        centerLegend.style.display = "flex"; 
    }
    }

    function loadGraph(url) {
    if (!cy) 
        initCy();

    showLoader();
    let minWeight = 0;
        try { 
        minWeight = parseFloat(new URL(url, window.location.href).searchParams.get("min_weight")) || 0; 
    } 

    catch(e){}
    fetch(url).then(r => r.json()).then(data => {
        const rawEdges = Array.isArray(data.edges) ? data.edges : [];
        let edges = rawEdges.filter(e => {
        const w = parseFloat(e && e.data && e.data.weight);
        if (isNaN(w)) return true;
        return w >= minWeight;
        });

    const edgeLimitInput = document.getElementById("edge-limit");
    let maxEdges = edgeLimitInput ? parseInt(edgeLimitInput.value, 10) : NaN;
    if (!isFinite(maxEdges) || maxEdges <= 0) maxEdges = edges.length;
    if (edges.length > maxEdges) edges = edges.slice(0, maxEdges);

    const nodes = Array.isArray(data.nodes) ? data.nodes : [];
    const infoBox = document.getElementById("edge-limit-info");
    if (infoBox) infoBox.textContent = `Narysowano ${edges.length} krawędzi.`;

    cy.batch(() => cy.elements().remove());
    cy.batch(() => cy.add(nodes));

    addEdgesInChunks(edges, 2000, 30, () => {
      try { cy.edges().unselectify(); cy.edges().ungrabify(); } catch(_) { cy.edges().forEach(ed => { try { ed.selectable(false); ed.grabbable(false); } catch(e){} }); }
      const hasPositions = nodes.some(n => n.position && typeof n.position.x === "number" && typeof n.position.y === "number");
      if (hasPositions) { cy.layout({ name: "preset" }).run(); fitAll(); applyFilters(); hideLoader(); } else {
        const layout = cy.layout({ name: "cose", padding: 40, idealEdgeLength: 200, edgeElasticity: 50.0, animate: false, nodeRepulsion: 400000, componentSpacing: 150, gravity: 0.25, nodeOverlap: 20, coolingFactor: 0.99, minTemp: 0.1 });
        layout.on("layoutstop", () => { fitAll(); applyFilters(); hideLoader(); });
        layout.run();
      }
      populateStateSelect(nodes);
    });
  }).catch(err => { hideLoader(); alert("Nie udało się wczytać grafu. Sprawdź konsolę."); console.error(err); });
}


function showTopList(list, metric) {
    const container = document.getElementById("top-list");
    container.innerHTML = "";
    if (!list || !list.length) { 
        container.textContent = "Brak wyników."; 
        return; 
    }

    const scoreLabel = metric === "weight" ? "Suma wag (in-degree)" : "Liczba interakcji (in-degree)";
    const table = document.createElement("table"); table.className = "top-table";
    const thead = document.createElement("thead"); thead.innerHTML = `<tr><th>#</th><th>Username</th><th>${scoreLabel}</th><th>Akcja</th></tr>`; table.appendChild(thead);
    const tbody = document.createElement("tbody");

    list.forEach((item, idx) => {
        const tr = document.createElement("tr");
        const rankTd = document.createElement("td"); rankTd.textContent = idx + 1;
        const userTd = document.createElement("td"); userTd.textContent = item.id;
        const scoreTd = document.createElement("td"); scoreTd.textContent = (typeof item.score === "number") ? item.score.toLocaleString("pl-PL") : item.score;
        const actionTd = document.createElement("td");
        const btn = document.createElement("button"); btn.textContent = "Pokaż w grafie"; btn.className = "btn btn-small";
        btn.addEventListener("click", () => {
        const node = cy.getElementById(item.id);
        if (!node || !node.nonempty || !node.nonempty()) { alert("Węzeł nie jest obecny w aktualnym rysowanym podzbiorze."); return; }
        cy.batch(() => {
            cy.elements().addClass("dimmed");
            cy.elements().removeClass("top-influencer");
            node.removeClass("dimmed");
            node.addClass("top-influencer");
        });

        try {
            cy.animate({ fit: { eles: node, padding: 60 }, duration: 400 });
        } 
        catch (e) {}
        });
        actionTd.appendChild(btn);
        tr.appendChild(rankTd); tr.appendChild(userTd); tr.appendChild(scoreTd); tr.appendChild(actionTd);
        tbody.appendChild(tr);
    });

    table.appendChild(tbody);
    container.appendChild(table);
    }


function fetchAndShowTop(metric, limit)
{
    fetch(`/api/top_influencers?metric=${encodeURIComponent(metric)}&limit=${encodeURIComponent(limit)}`)
        .then(r => r.json())
        .then(j => {
        if (!j.top) { 
            document.getElementById("top-list").textContent = "Błąd pobierania wyników."; 
            return; 
        }

        showTopList(j.top, metric);
        const ids = j.top.map(x => x.id);

        cy.batch(() => {
            cy.elements().addClass("dimmed");
            cy.elements().removeClass("top-influencer");
            ids.forEach(id => {
            const n = cy.getElementById(id);
            if (n && n.nonempty && n.nonempty()) { 
                n.removeClass("dimmed"); 
                n.addClass("top-influencer"); 
            }
            });
        });
        showCenterLegend();
        const uname = (document.getElementById("username-input") || {}).value || "";
        if (uname) { 
            const cent = cy.getElementById(uname); 
            if (cent && cent.nonempty && cent.nonempty()) 
                cent.addClass("center"); }
        })
        .catch(err => { document.getElementById("top-list").textContent = "Błąd: " + err; });
}

function loadAnalysis() 
{
    const container = document.getElementById("analysis-content");
    const errorBox = document.getElementById("analysis-error");
    if (container) 
        container.innerHTML = '<div class="analysis-placeholder">Ładuję statystyki interakcji...</div>';

    fetch("/api/analysis").then(r => r.ok ? r.json() : Promise.reject(r.status)).then(renderAnalysis).catch(() => {
        if (errorBox) { 
            errorBox.textContent = "Nie udało się pobrać analizy interakcji."; 
            errorBox.style.display = "block"; }
        if (container) c
        ontainer.innerHTML = "";
    });
}

function renderAnalysis(data) 
{
    const container = document.getElementById("analysis-content");
    const errorBox = document.getElementById("analysis-error");
    
    if (!container) 
        return;

    if (errorBox) 
        errorBox.style.display = "none";

    const {
        intra_party_count = 0, inter_party_count = 0,
        intra_state_count = 0, inter_state_count = 0,
        total_edges = 0, total_nodes = 0,
        nodes_by_party = [], nodes_by_state = []
    } = data || {};

    let dem = 0, rep = 0, other = 0;

    (nodes_by_party || []).forEach(r => { const p = r.party || "OTHER"; const c = r.count || 0; if (p === "D") dem += c; else if (p === "R") rep += c; else other += c; });
    const distinctStates = (nodes_by_state || []).length;
    const topStatesText = (nodes_by_state || []).filter(r => r.state).slice(0,3).map(r => `${r.state} (${r.count})`).join(", ") || "—";

    function fmt(v){ return (v===null||v===undefined) ? "0" : (typeof v.toLocaleString === "function" ? v.toLocaleString("pl-PL") : String(v)); }
    function pct(part,total){ if (!total) return "–"; return ((part/total)*100).toFixed(1) + " %"; }
    
    container.innerHTML = `
    <div class="analysis-card">
        <h5>Rozmiar grafu</h5> 
        <div class="analysis-number"> 
            ${fmt(total_nodes)} węzłów <br> 
            ${fmt(total_edges)} krawędzi
        </div>
    </div>

    <div class="analysis-card">
        <h5>Węzły – stany</h5>
        <div class="analysis-number"> ${fmt(distinctStates)} stanów </div>
        <br>
        <div class="analysis-sub"> Najwięcej reprezentantów: <br> ${topStatesText}</div>
    </div>

    <div class="analysis-card">
        <h5>Interakcje między partiami</h5>
        <div class="analysis-number">
            <span style="color:#3c6dd7; font-weight:600"> ${fmt(intra_party_count)}</span> 
            vs 
            <span style="color:#d97b2e; font-weight:600"> ${fmt(inter_party_count)}</span>
        </div>

        <div class="analysis-sub">
            <br>
            <span style="color:#3c6dd7"> Wewnątrz partii: </span> 
            ${pct(intra_party_count,intra_party_count+inter_party_count)} <br> 

            <span style="color:#d97b2e"> Między partiami:</span> 
            ${pct(inter_party_count,intra_party_count+inter_party_count)}
        </div>
    </div>

    <div class="analysis-card">
        <h5>Interakcje między stanami</h5>
        <div class="analysis-number">
            <span style="color:#2ca02c; font-weight:600"> ${fmt(intra_state_count)}</span> 
            vs 
            <span style="color:#9467bd; font-weight:600"> ${fmt(inter_state_count)} </span>
        </div>
        <br>
        <div class="analysis-sub">
            <span style="color:#2ca02c"> W obrębie stanu:</span> 
            ${pct(intra_state_count,intra_state_count+inter_state_count)}<br>
            <span style="color:#9467bd"> Między stanami:</span> 
            ${pct(inter_state_count,intra_state_count+inter_state_count)}
        </div>
    </div>

    <div class="analysis-card">
        <h5>Węzły – partie</h5>
        <div class="analysis-number">
            <span style="color:#4f8ae2; font-weight:600"> ${fmt(dem)}</span> 
            vs 
            <span style="color:#e05b5b; font-weight:600"> ${fmt(rep)}</span>
        </div>
        <br>

        <div class="analysis-sub">
            <span style="color:#4f8ae2;">Demokraci:</span> ${pct(dem,total_nodes)} <br>
            <span style="color:#e05b5b;">Republikanie:</span> ${pct(rep,total_nodes)} <br>
        </div>
    </div>


    `;
}


function openLogModal() {
    const modal = document.getElementById("log-modal");
    const out = document.getElementById("log-output");
    modal.style.display = "flex";
    out.textContent = "";
    out.scrollTop = out.scrollHeight;
}

function closeLogModal() {
    const modal = document.getElementById("log-modal");
    modal.style.display = "none";
}

function appendLogLine(text) {
  const out = document.getElementById("log-output");
  if (!out) 
    return;
  out.textContent += text + "\n";
  out.scrollTop = out.scrollHeight;
}

function startLogStream(uploadId) {
  const src = new EventSource(`/api/upload/logs/${uploadId}`);
  src.addEventListener("message", (e) => {
    try {
      const d = JSON.parse(e.data);
      if (d.type === "log") appendLogLine(d.msg);
      if (d.type === "done") {
        appendLogLine("[KONIEC IMPORTU]");
        src.close();
      }
    } catch (err) {
      appendLogLine("[Błąd parsowania logu] " + e.data);
    }
  });
  src.addEventListener("error", () => {
  });
  return src;
}

document.getElementById("btn-upload")?.addEventListener("click", async () => {
    const nodesInput = document.getElementById("nodes-file");
    const edgesInput = document.getElementById("edges-file");
    const status = document.getElementById("upload-status");

    if (!nodesInput.files.length && !edgesInput.files.length) {
        status.textContent = "Wybierz przynajmniej jeden plik.";
        return;
    }
    const fd = new FormData();

    if (nodesInput.files.length) 
        fd.append("nodes", nodesInput.files[0]);

    if (edgesInput.files.length) 
        fd.append("edges", edgesInput.files[0]);

    status.textContent = "Wysyłam pliki...";
    try {
        const res = await fetch("/api/upload", { method: "POST", body: fd });
        const j = await res.json();
        
        if (!res.ok) 
        {
            status.textContent = "Błąd: " + (j.error || res.statusText);
            return;
        }
        status.textContent = "Upload rozpoczęty, id: " + j.upload_id;
        openLogModal();
        const ev = startLogStream(j.upload_id);
        document.getElementById("log-close").onclick = () => {
        ev.close();
        closeLogModal();
        };
    } catch (err) {
        status.textContent = "Błąd wysyłania: " + err;
    }
    });

    document.getElementById("btn-show-console")?.addEventListener("click", () => {
    openLogModal();
});


function initHandlers() 
{
    const btnFull = document.getElementById("btn-full");
    const btnEgo = document.getElementById("btn-ego");
    const btnReset = document.getElementById("btn-reset");
    const btnTop = document.getElementById("btn-top");
    const btnUpload = document.getElementById("btn-upload");
    const partyFilter = document.getElementById("party-filter");
    const stateFilter = document.getElementById("state-filter");
    const metricSelect = document.getElementById("metric-select");
    const topLimit = document.getElementById("top-limit");
    const usernameInput = document.getElementById("username-input");

    btnFull && btnFull.addEventListener("click", () => { 
        hideCenterLegendAndNode(); 
        const el = document.getElementById("edge-limit"); 
        const lim = el ? el.value : 300; 
        loadGraph(`/api/graph?limit=${encodeURIComponent(lim)}`); 
    });

    btnEgo && btnEgo.addEventListener("click", () => {
        hideCenterLegendAndNode();

        const uname = usernameInput ? usernameInput.value.trim() : "";
        let depth = 1;
        const depthEl = document.getElementById("depth-select");
        if (depthEl && depthEl.value) { 
            const d = parseInt(depthEl.value,10); 
            if (isFinite(d) && d>0) 
                depth = d; 
            }

        if (!uname) { 
            alert("Podaj username (np. RepJoshG)."); 
            return; 
        }
        loadGraph(`/api/ego/${encodeURIComponent(uname)}?depth=${depth}`);
    });

    btnReset && btnReset.addEventListener("click", () => { 
        if (!cy) 
            return; 
        cy.elements().removeClass("faded"); 
        fitAll(); });

    partyFilter && partyFilter.addEventListener("change", applyFilters);
    stateFilter && stateFilter.addEventListener("change", applyFilters);

    btnTop && btnTop.addEventListener("click", () => {
        const metric = metricSelect ? metricSelect.value : "count";
        const limit = topLimit ? parseInt(topLimit.value,10) || 20 : 20;
        fetchAndShowTop(metric, limit);
    });
}

document.addEventListener("DOMContentLoaded", () => {
    initCy();
    initHandlers();
    populateUsernameList();
    loadAnalysis();
    loadGraph("/api/graph?limit=400");
});


function attachConsoleButtons() {
  const btnShow = document.getElementById("btn-show-console");
  const btnClose = document.getElementById("log-close");

  btnShow?.addEventListener("click", () => {
    openLogModal();
  });

  btnClose?.addEventListener("click", () => {
    if (currentLogEventSource) {
      try { currentLogEventSource.close(); } catch (e) {}
      currentLogEventSource = null;
    }
    closeLogModal();
  });
}

document.addEventListener("DOMContentLoaded", attachConsoleButtons);
