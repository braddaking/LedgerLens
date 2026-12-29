import unittest, json
from unittest.mock import patch
from server import report, normalize, cache, ROOT


class LedgerTest(unittest.TestCase):
    def setUp(self):
        cache.clear()
        self.a = report("AAPL", False)
        self.sub = dict(
            cik=320193,
            tickers=["AAPL"],
            filings={
                "recent": dict(
                    form=["10-K"] * 3,
                    reportDate=[],
                    filingDate=[],
                    primaryDocument=[],
                    accessionNumber=[],
                )
            },
        )
        self.tags = {}
        self.facts = dict(cik=320193, entityName="Apple", facts={"us-gaap": self.tags})
        for y in self.a["years"]:
            r = self.sub["filings"]["recent"]
            for k, v in zip(
                ["reportDate", "filingDate", "primaryDocument", "accessionNumber"],
                [y["end"], y["filed"], y["url"].split("/")[-1], y["accession"]],
            ):
                r[k].append(v)
            for tag, v in zip(y["tags"], y["values"]):
                self.tags.setdefault(tag, {"units": {"USD": []}})["units"][
                    "USD"
                ].append(
                    dict(
                        form="10-K",
                        fp="FY",
                        start=y["start"],
                        end=y["end"],
                        accn=y["accession"],
                        val=v,
                    )
                )
        self.units = self.tags["NetIncomeLoss"]["units"]

    def run_norm(self):
        return normalize("AAPL", self.sub, self.facts)

    def test_recompute(self):
        self.assertEqual(self.run_norm()["years"], self.a["years"])
        self.assertEqual(self.a["years"][0]["values"][5], 98767000000)

    def test_conflict(self):
        self.units["USD"].append(dict(self.units["USD"][0], val=7))
        self.assertRaises(ValueError, self.run_norm)

    def test_currency(self):
        self.units["EUR"] = self.units.pop("USD")
        self.assertRaises(ValueError, self.run_norm)

    def test_quarter(self):
        self.units["USD"][0]["start"] = "2025-07-01"
        self.assertRaises(ValueError, self.run_norm)

    def test_lookup(self):
        self.assertRaises(KeyError, report, "../AAPL", True)

    def test_cache(self):
        self.a.pop("mode")
        with patch("server.pull", side_effect=[self.a, TimeoutError()]) as pull, patch(
            "server.time.monotonic", side_effect=[1, 2, 10, 4000, 4001]
        ):
            report("AAPL", True)
            report("AAPL", True)
            self.assertEqual(report("AAPL", True)["mode"], "Stale cache")
            self.assertEqual(pull.call_count, 2)
