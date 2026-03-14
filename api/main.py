"""
年金機構 社会保険加入者数検索 API
"""
from __future__ import annotations

import re
from contextlib import asynccontextmanager
from dataclasses import asdict, dataclass

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from playwright.async_api import async_playwright, Page, Browser
from pydantic import BaseModel

URL = "https://www2.nenkin.go.jp/do/search_section/"

# ---------------------------------------------------------------------------
# データ型
# ---------------------------------------------------------------------------

@dataclass
class OfficeInfo:
    corporate_number: str
    name: str
    address: str
    status: str
    pension_office: str
    applied_date: str
    insured_count: int


class SearchRequest(BaseModel):
    numbers: list[str]


# ---------------------------------------------------------------------------
# Playwright ブラウザ管理
# ---------------------------------------------------------------------------

_pw = None
_browser: Browser | None = None


async def get_browser() -> Browser:
    global _pw, _browser
    if _browser is None:
        _pw = await async_playwright().start()
        _browser = await _pw.chromium.launch(headless=True)
    return _browser


async def close_browser():
    global _pw, _browser
    if _browser:
        await _browser.close()
        _browser = None
    if _pw:
        await _pw.stop()
        _pw = None


@asynccontextmanager
async def lifespan(app: FastAPI):
    yield
    await close_browser()


# ---------------------------------------------------------------------------
# 検索ロジック
# ---------------------------------------------------------------------------

async def search_by_corporate_number(page: Page, corp_number: str) -> list[OfficeInfo]:
    await page.goto(URL, wait_until="networkidle", timeout=30000)
    await page.click("#hdnSearchCriteria3")
    await page.fill("#txtHoujinNo", corp_number)
    await page.click("#search")
    await page.wait_for_load_state("networkidle", timeout=30000)

    results = []
    tables = await page.query_selector_all("table")
    if len(tables) < 2:
        return results

    rows = await tables[1].query_selector_all("tbody tr")

    for row in rows:
        cells = await row.query_selector_all("td")
        if len(cells) < 8:
            continue

        texts = []
        for c in cells:
            t = await c.inner_text()
            texts.append(t.strip())

        try:
            count = int(texts[7].replace(",", ""))
        except (ValueError, IndexError):
            count = 0

        results.append(OfficeInfo(
            corporate_number=texts[2] if len(texts) > 2 else corp_number,
            name=texts[0],
            address=texts[1],
            status=texts[4].replace("\n", " ").strip(),
            pension_office=texts[5],
            applied_date=texts[6],
            insured_count=count,
        ))

    return results


# ---------------------------------------------------------------------------
# FastAPI アプリ
# ---------------------------------------------------------------------------

app = FastAPI(title="年金機構 被保険者数検索 API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.post("/api/search")
async def search(req: SearchRequest):
    # バリデーション
    valid = []
    for num in req.numbers:
        num = num.strip()
        if not re.match(r"^\d{13}$", num):
            continue
        valid.append(num)

    if not valid:
        raise HTTPException(status_code=400, detail="有効な法人番号がありません（13桁の数字）")

    browser = await get_browser()
    page = await browser.new_page()

    try:
        all_results = []
        for num in valid:
            results = await search_by_corporate_number(page, num)
            if results:
                all_results.extend([asdict(r) for r in results])
            else:
                all_results.append({
                    "corporate_number": num,
                    "name": "該当なし",
                    "address": "",
                    "status": "",
                    "pension_office": "",
                    "applied_date": "",
                    "insured_count": 0,
                })
        return {"results": all_results}
    finally:
        await page.close()
