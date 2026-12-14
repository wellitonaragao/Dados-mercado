"""Sonda temporária, rodada 5: leilões recentes e anunciados, crus."""
import json
from pathlib import Path
import requests
OUT = Path("testes/sondas/saida07"); OUT.mkdir(parents=True, exist_ok=True)
FD = "https://api.fiscaldata.treasury.gov/services/api/fiscal_service"
log = []
for ep, q in [("/v1/accounting/od/auctions_query", {"sort": "-auction_date", "page[size]": 25}),
              ("/v1/accounting/od/auctions_query", {"sort": "-record_date", "page[size]": 5}),
              ("/v1/accounting/od/upcoming_auctions", {"sort": "-record_date", "page[size]": 10})]:
    r = requests.get(FD + ep, params=q, timeout=120)
    j = r.json()
    log.append(f"## {ep} {q} {r.status_code} meta={json.dumps(j.get('meta', {}).get('total-count'))}")
    for x in j.get("data", []):
        log.append(json.dumps({k: x.get(k) for k in ["record_date", "auction_date", "security_type", "security_term", "bid_to_cover_ratio",
                                                     "high_yield", "high_investment_rate", "offering_amt", "total_accepted", "announcemt_date"]}))
(OUT / "leiloes_crus.txt").write_text("\n".join(log))
