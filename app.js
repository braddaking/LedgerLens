const $ = (id) => document.getElementById(id),
  dialog = document.querySelector("dialog");
const labels = [
  "Revenue",
  "Operating income",
  "Net income",
  "Operating cash flow",
  "Capital expenditures",
  "Free cash flow",
  "Operating margin",
];
const formula = (y, i) =>
  y.tags[i]
    ? "us-gaap:" + y.tags[i]
    : i === 5
      ? "Operating cash flow − Capital expenditures"
      : "100 × Operating income ÷ Revenue";
const fmt = (v, i) =>
  i === 6 ? v.toFixed(2) + "%" : "$" + (v / 1e9).toFixed(2) + "B";
function delta(c, i) {
  const [a, b] = c.years.map((y) => y.values[i]);
  return i === 6 ? a - b : b === 0 ? null : (100 * (a - b)) / Math.abs(b);
}
const flagged = (c, i) =>
  delta(c, i) == null || Math.abs(delta(c, i)) >= (i === 6 ? 3 : 20);
function change(c, i) {
  const d = delta(c, i);
  return d === null
    ? "N/A"
    : (d > 0 ? "+" : "") + d.toFixed(1) + (i === 6 ? " pp" : "%");
}
let companies,
  index = 0,
  key,
  events,
  signals;
const buttons = ["refresh", "review", "exportBtn"];
const link = (y) =>
  `<a href="${y.url}" target="_blank" rel="noopener noreferrer">10-K →</a>`;
async function load(refresh = false) {
  buttons.forEach((b) => ($(b).disabled = true));
  $("workspace").inert = true;
  $("status").textContent = refresh
    ? "Checking SEC submissions and company facts…"
    : "Loading…";
  try {
    const next = await Promise.all(
      ["AAPL", "MSFT"].map(async (t) => {
        const r = await fetch("/api/" + t + (refresh ? "?refresh=1" : ""));
        if (!r.ok) throw Error();
        return r.json();
      }),
    );
    companies = next;
    key = "review-v1:" + JSON.stringify(companies);
    try {
      events = JSON.parse(localStorage.getItem(key) || "[]");
    } catch {
      events = [];
    }
    signals = companies.flatMap((c) =>
      labels.flatMap((l, i) =>
        flagged(c, i) ? [c.ticker + " · " + l + " " + change(c, i)] : [],
      ),
    );
    const mismatch =
      new Set(companies.map((c) => c.years[0].end.slice(0, 4))).size > 1 ||
      new Set(companies.map((c) => c.mode)).size > 1;
    if (mismatch)
      signals.push("Source modes or fiscal years differ. Approval blocked.");
    $("status").textContent =
      [
        ...new Set(
          companies.map((c) => [c.mode, c.error].filter(Boolean).join(" — ")),
        ),
      ].join(" / ") +
      "   ·   Retrieved " +
      companies
        .map((c) => c.sources[1].retrieved)
        .sort()[0]
        .slice(0, 16)
        .replace("T", " ") +
      " UTC (earliest facts)" +
      (mismatch ? " · Mixed comparison" : "");
    render();
  } catch {
    $("status").textContent =
      "Load failed. Previous view retained if available. Retry Refresh SEC.";
  }
  $("workspace").inert = false;
  buttons.forEach((b) => ($(b).disabled = !companies && b !== "refresh"));
}
function render() {
  $("workspace").innerHTML =
    `<section><div class="row pad"><h2>Key metrics</h2><small>USD billions &nbsp; / &nbsp; YoY</small></div>
 <table><thead><tr><th>Metric</th>${companies.map((c, j) => `<th><b class="dot d${j}"></b>${c.ticker} <small>FY${c.years[0].end.slice(2, 4)}</small><sub>${c.ticker === "AAPL" ? "Apple" : "Microsoft"}</sub><sub>${c.years[0].end} &nbsp; ${link(c.years[0])}</sub></th>`).join("")}</tr></thead>
 <tbody>${labels.map((l, i) => `<tr class="${i === index ? "selected" : ""}"><td><button data-index="${i}">${l}</button></td>${companies.map((c) => `<td>${fmt(c.years[0].values[i], i)}<sub class="${flagged(c, i) ? "flag" : delta(c, i) > 0 ? "up" : ""}">${flagged(c, i) ? "⚑ " : ""}${change(c, i)}</sub></td>`).join("")}</tr>`).join("")}</tbody></table></section>
 <aside><section class="pad"><small>THREE-YEAR TREND</small><h2>${labels[index]}</h2>${chart()}
 <div class="legend"><b class="dot"></b>AAPL &nbsp; <b class="dot d1"></b>MSFT</div>
 <button class="wide" id="trace">View formula & sources &nbsp; →</button></section>
 <section class="pad"><div class="row"><h2>Review queue</h2><small class="badge">${signals.length} flags</small></div>
 ${signals.map((s) => `<p class="signal">${s}</p>`).join("")}
 <div class="row"><small>${events.at(-1)?.decision || "Pending review"}</small><button id="open">Open brief →</button></div></section></aside>`;
  document.querySelectorAll("[data-index]").forEach(
    (b) =>
      (b.onclick = () => {
        index = +b.dataset.index;
        render();
        document
          .querySelectorAll("[data-index]")
          [index].focus({ preventScroll: true });
      }),
  );
  $("trace").onclick = trace;
  $("open").onclick = brief;
}
function chart() {
  const signed = companies.some((c) =>
      c.years.some((y) => y.values[index] < 0),
    ),
    base = signed ? 86 : 138;
  const max =
    Math.max(
      ...companies.flatMap((c) =>
        c.years.map((y) => Math.abs(y.values[index])),
      ),
    ) || 1;
  return `<svg viewBox="0 0 340 175" role="img" aria-label="Annual values by company"><path stroke="#dee6ea" stroke-dasharray="4" d="M0 38H340M0 88H340M0 138H340"/>${[
    2, 1, 0,
  ]
    .map((k, n) =>
      companies
        .map((c, j) => {
          const y = c.years[k],
            v = y.values[index],
            h = (Math.abs(v) / max) * (signed ? 52 : 110),
            x = 12 + n * 113 + j * 46;
          return `<rect x="${x + 5}" y="${base - (v < 0 ? 0 : h)}" width="35" height="${h}" rx="3" fill="${j ? "#6080d8" : "#008876"}"/><text x="${x + 22}" y="${base + (v < 0 ? h + 10 : -7 - h)}">${(index === 6 ? v : v / 1e9).toFixed(1)}${index === 6 ? "%" : ""}</text><text x="${x + 22}" y="160">FY${y.end.slice(2, 4)}</text>`;
        })
        .join(""),
    )
    .join("")}</svg>`;
}
function show(title, html) {
  $("title").textContent = title;
  $("detail").innerHTML = html;
  dialog.showModal();
}
function trace() {
  show(
    labels[index],
    `<p>YoY = (current − prior) ÷ |prior| × 100. Margin changes use percentage points. Zero base yields N/A.</p>` +
      companies
        .map(
          (c) =>
            `<h3>${c.ticker} · CIK ${c.cik} · ${c.mode}</h3>` +
            c.years
              .map(
                (y) =>
                  `<article><b>${y.start} → ${y.end}</b> &nbsp; ${link(y)}<p>${formula(y, index)}<br>${index === 5 ? y.values[3] + " − " + y.values[4] + " = " : index === 6 ? "100 × " + y.values[1] + " ÷ " + y.values[0] + " = " : ""}${y.values[index]} ${index === 6 ? "%" : "USD"}</p>Filed ${y.filed} · ${y.accession}</article>`,
              )
              .join("") +
            c.sources
              .map(
                (s, i) =>
                  `<p><a href="${s.url}" target="_blank" rel="noreferrer">${i ? "Company facts" : "Submissions"} →</a> · ${s.retrieved}</p>`,
              )
              .join(""),
        )
        .join(""),
  );
}
function brief() {
  show(
    "Analyst review",
    `<p>${companies.map((c) => c.ticker + " through " + c.years[0].end + " · " + c.mode + " " + link(c.years[0])).join("<br>")}</p>
 <h3>Exceptions</h3>Absolute YoY change ≥20%, margin shift ≥3 pp or missing baseline.
 ${signals.map((s) => `<p class="signal">${s}</p>`).join("") || "<p>No exceptions</p>"}
 <p>Check capital spending against cash generation. Compare fiscal cutoffs before drawing conclusions.</p>
 <form>${companies.some((c) => c.error) ? "<p>Refresh failed. Approval disabled until successful refresh or reload into fixture mode.</p>" : ""}<label>Decision rationale<textarea required minlength="10" maxlength="500" placeholder="Document the evidence and any follow-up"></textarea></label>
 <label><input type="checkbox" required> I reviewed the filings, source dates and exceptions.</label>
 <p><button value="Returned">Return for revision</button> <button class="primary" value="Approved" ${signals.some((s) => s.includes("blocked")) || companies.some((c) => c.error) ? "disabled" : ""}>Approve brief</button></p></form>
 <h3>Local decision history</h3><div id="log"></div><button id="download">Download audit JSON</button>`,
  );
  $("log").textContent =
    events
      .map((e) => e.time + " · " + e.decision + " — " + e.note)
      .join("\n") || "No decisions recorded.";
  $("download").onclick = () =>
    save(
      JSON.stringify({ labels, companies, signals, events }, null, 2),
      "json",
    );
  document.querySelector("form").onsubmit = (e) => {
    e.preventDefault();
    const note = document.querySelector("textarea").value.trim();
    if (note.length < 10)
      return alert("Enter at least 10 characters of rationale.");
    const next = [
      ...events,
      {
        decision: e.submitter.value,
        note,
        time: new Date().toISOString(),
        acknowledged: true,
      },
    ];
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      return alert("Local storage unavailable. Decision was not saved.");
    }
    events = next;
    render();
    brief();
  };
}
function save(data, ext) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([data], { type: ext === "csv" ? "text/csv" : "application/json" }),
  );
  a.download = "ledgerlens." + ext;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
$("exportBtn").onclick = () =>
  save(
    [
      [
        "Ticker",
        "Mode",
        "Start",
        "End",
        "Filed",
        "Metric",
        "Value",
        "Unit",
        "Source or formula",
        "Filing",
        "Facts retrieved",
        "Latest change",
        "Flag",
      ],
      ...companies.flatMap((c) =>
        c.years.flatMap((y, k) =>
          labels.map((l, i) => [
            c.ticker,
            c.mode,
            y.start,
            y.end,
            y.filed,
            l,
            y.values[i],
            i === 6 ? "percent" : "USD",
            formula(y, i),
            y.url,
            c.sources[1].retrieved,
            k ? "" : change(c, i).replace(/^\+/, ""),
            k ? "" : flagged(c, i),
          ]),
        ),
      ),
    ]
      .map((row) => row.join(","))
      .join("\r\n"),
    "csv",
  );
$("refresh").onclick = () => load(true);
$("review").onclick = brief;
$("closeBtn").onclick = () => dialog.close();
load();
