"""Single-operator EDGAR workbench."""

import datetime as dt
import json, os, re, time, urllib.request, logging
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import Lock

mutex = Lock()
from pathlib import Path

CIKS = {"AAPL": 320193, "MSFT": 789019}
TAGS = [
    [
        "RevenueFromContractWithCustomerExcludingAssessedTax",
        "Revenues",
        "SalesRevenueNet",
    ],
    ["OperatingIncomeLoss"],
    ["NetIncomeLoss"],
    ["NetCashProvidedByUsedInOperatingActivities"],
    ["PaymentsToAcquirePropertyPlantAndEquipment"],
]
LABELS = [
    "Revenue",
    "Operating income",
    "Net income",
    "Operating cash flow",
    "Capital expenditures",
    "Free cash flow",
    "Operating margin",
]
ROOT = Path(__file__).parent
cache = {}
last = 0


def normalize(ticker, sub, facts, cutoff="9999"):
    cik = CIKS[ticker]
    if int(sub["cik"]) != cik or facts["cik"] != cik or ticker not in sub["tickers"]:
        raise ValueError("identity")
    r = sub["filings"]["recent"]
    years = []
    for i, form in enumerate(r["form"]):
        end = r["reportDate"][i]
        if form == "10-K":
            dt.date.fromisoformat(r["filingDate"][i])
            dt.date.fromisoformat(end)
        if form != "10-K" or end[:4] > cutoff:
            continue
        accession = r["accessionNumber"][i]
        doc = r["primaryDocument"][i]
        if not re.fullmatch(
            r"[0-9]{10}-[0-9]{2}-[0-9]{6}", accession
        ) or not re.fullmatch(r"[\w.-]+\.html?", doc):
            raise ValueError("filing path")
        values, tags, starts = [], [], set()
        for alternatives in TAGS:
            matches = []
            for tag in alternatives:
                for f in (
                    facts["facts"]["us-gaap"]
                    .get(tag, {})
                    .get("units", {})
                    .get("USD", [])
                ):
                    if (f["accn"], f["end"], f["form"], f["fp"]) != (
                        accession,
                        end,
                        form,
                        "FY",
                    ):
                        continue
                    duration = dt.date.fromisoformat(end) - dt.date.fromisoformat(
                        f["start"]
                    )
                    if 350 <= duration.days <= 379:
                        if type(f["val"]) is not int:
                            raise ValueError("expected whole dollars")
                        matches.append((tag, f["val"]))
                        starts.add(f["start"])
            if len({v for _, v in matches}) != 1 or len(starts) != 1:
                raise ValueError(
                    "missing or conflicting USD period: " + alternatives[0]
                )
            tags.append(matches[0][0])
            values.append(matches[0][1])
        if values[0] <= 0 or values[4] < 0:
            raise ValueError("sign")
        values.extend([values[3] - values[4], 100 * values[1] / values[0]])
        years.append(
            dict(
                start=starts.pop(),
                end=end,
                accession=accession,
                filed=r["filingDate"][i],
                url=f"https://www.sec.gov/Archives/edgar/data/{cik}/{accession.replace('-','')}/{doc}",
                values=values,
                tags=tags,
            )
        )
        if len(years) == 3:
            break
    if len(years) != 3 or any(
        (dt.date.fromisoformat(a["start"]) - dt.date.fromisoformat(b["end"])).days != 1
        for a, b in zip(years, years[1:])
    ):
        raise ValueError("nonconsecutive periods")
    return dict(ticker=ticker, cik=cik, name=facts["entityName"], years=years)


def pull(ticker, cutoff="9999"):
    global last
    ua = os.getenv("SEC_USER_AGENT", "")
    if not re.fullmatch(r"[ -~]{4,100} [^\s@]+@[^\s@]+\.[a-zA-Z]+", ua):
        raise ValueError("configure SEC_USER_AGENT")
    data = []
    sources = []
    for path in ["submissions", "api/xbrl/companyfacts"]:
        url = f"https://data.sec.gov/{path}/CIK{CIKS[ticker]:010}.json"
        time.sleep(max(0, last + 0.55 - time.monotonic()))
        last = time.monotonic()
        with urllib.request.urlopen(
            urllib.request.Request(url, headers={"User-Agent": ua}), timeout=12
        ) as res:
            data.append(json.loads(res.read(30000000)))
            sources.append(
                dict(
                    url=url,
                    status=res.status,
                    retrieved=dt.datetime.now(dt.timezone.utc).isoformat(
                        timespec="seconds"
                    ),
                )
            )
            logging.info("%s", sources[-1])
    return dict(**normalize(ticker, *data, cutoff), sources=sources)


def report(ticker, refresh):
    if ticker not in CIKS:
        raise KeyError
    fixture = json.loads((ROOT / f"{ticker}.json").read_text())
    if not refresh:
        return dict(**fixture, mode="Offline fixture")
    stamp, result, error = cache.get(ticker, (-1e10, None, None))
    if time.monotonic() - stamp >= (60 if error else 3600):
        try:
            result = pull(ticker)
            error = None
        except Exception as exc:
            logging.warning("%s refresh failed %s", ticker, type(exc).__name__)
            error = (
                str(exc)
                if isinstance(exc, ValueError)
                and str(exc).startswith(("configure", "missing", "nonconsecutive"))
                else "SEC unavailable or validation failed"
            )
        cache[ticker] = (time.monotonic(), result, error)
    return dict(
        **(result or fixture),
        mode=(
            ("Stale cache" if result else "Offline fixture")
            if error
            else "SEC · 1h cache"
        ),
        error=error,
    )


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.headers.get("Host") not in ("localhost:8040", "127.0.0.1:8040"):
            return self.send_error(403)
        files = {
            "/": ("index.html", "text/html"),
            "/app.js": ("app.js", "text/javascript"),
            "/style.css": ("style.css", "text/css"),
        }
        match = re.fullmatch("/api/(AAPL|MSFT)([?]refresh=1)?", self.path)
        if match:
            with mutex:
                body = json.dumps(report(match[1], bool(match[2]))).encode()
            mime = "application/json"
        elif self.path in files:
            name, mime = files[self.path]
            body = (ROOT / name).read_bytes()
        else:
            return self.send_error(404)
        self.send_response(200)
        self.send_header("Content-Type", mime + "; charset=utf-8")
        self.send_header(
            "Content-Security-Policy",
            "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
        )
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    ThreadingHTTPServer(("127.0.0.1", 8040), Handler).serve_forever()
