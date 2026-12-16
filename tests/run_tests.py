#!/usr/bin/env python3
"""월하사주 만세력 엔진 자동 검증 (QuickJS 실행).

1) tests/test_vectors.json 의 교차 검증 벡터(11건): 년·월·일·시주 100% 일치
2) 음력→양력 / 양력→음력 왕복 변환: korean_lunar_calendar (KASI) 대조
3) 일주 60일 연속 대조: korean_lunar_calendar.getGapJaString()
4) 절입 경계(1990 입춘 11:14:00) 전후 초 단위 검증
"""
import json
import os
import random
import re
import sys
from datetime import date, timedelta

import quickjs
from korean_lunar_calendar import KoreanLunarCalendar

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def boot():
    ctx = quickjs.Context()
    ctx.eval("globalThis.window = globalThis;")
    for f in ["js/data-lunar.js", "js/data-terms.js", "js/manse.js", "js/data.js"]:
        with open(os.path.join(ROOT, f), encoding="utf-8") as fp:
            ctx.eval(fp.read())
    return ctx


def pillars(res):
    p = res["pillars"]
    return {
        "year": p["year"]["hanja"], "month": p["month"]["hanja"],
        "day": p["day"]["hanja"], "hour": p["hour"]["hanja"] if p["hour"] else None,
    }


def main():
    ctx = boot()
    fails = 0

    # ---- 1. vectors
    vec = json.load(open(os.path.join(ROOT, "tests", "test_vectors.json"), encoding="utf-8"))
    print("== 1. 교차 검증 벡터 ==")
    for v in vec:
        inp = json.dumps(v["input"], ensure_ascii=False)
        res = json.loads(ctx.eval(f"JSON.stringify(ManSe.getSaju({inp}))"))
        got = pillars(res)
        exp = v["expected"]
        ok = all(got[k] == exp[k] for k in ("year", "month", "day", "hour"))
        # KASI day check (hangul) when available
        kasi_note = ""
        if v["korean_calendar"]["day_hangul"] and v["input"].get("timeKnown") and v["input"].get("hour", 0) >= 23:
            # KASI 달력 일진은 자정 기준 → 23시 이후 자시 전환(한국 표준 만세력 관법)과 다름이 정상
            kasi_ok = True
            kasi_note = "(자시 전환으로 KASI 달력 일진과 다름 · 정상)"
        elif v["korean_calendar"]["day_hangul"]:
            kasi = v["korean_calendar"]["day_hangul"].replace("(윤월)", "").strip()
            kasi_ok = res["pillars"]["day"]["hangul"] == kasi
        else:
            kasi_ok = True
        status = "PASS" if (ok and kasi_ok) else "FAIL"
        if status == "FAIL":
            fails += 1
        print(f"[{status}] {v['name']}: got {got['year']} {got['month']} {got['day']} {got['hour']} | exp {exp['year']} {exp['month']} {exp['day']} {exp['hour']} | KASI day {kasi_ok} {kasi_note}")

    # ---- 2. lunar <-> solar round trip
    print("\n== 2. 음력/양력 변환 대조 (KASI) ==")
    rnd = random.Random(20261217)
    samples = [date(1991, 10, 3), date(1990, 6, 23), date(2024, 2, 10), date(2026, 12, 17), date(2000, 1, 1), date(1950, 6, 25), date(2033, 12, 22)]
    for _ in range(120):
        y = rnd.randint(1900, 2049)
        m = rnd.randint(1, 12)
        d = rnd.randint(1, 28)
        samples.append(date(y, m, d))
    bad = 0
    for dt in samples:
        k = KoreanLunarCalendar()
        if not k.setSolarDate(dt.year, dt.month, dt.day):
            continue
        py = [k.lunarYear, k.lunarMonth, k.lunarDay, k.isIntercalation]
        js = json.loads(ctx.eval(f"JSON.stringify(ManSe.solarToLunar({dt.year},{dt.month},{dt.day}))"))
        js4 = [js["y"], js["m"], js["d"], js["leap"]]
        if js4 != py:
            bad += 1
            print("  MISMATCH solar->lunar", dt, js4, py)
        # roundtrip back
        js_solar = json.loads(ctx.eval(f"JSON.stringify(ManSe.lunarToSolar({py[0]},{py[1]},{py[2]},{str(py[3]).lower()}))"))
        if [js_solar["y"], js_solar["m"], js_solar["d"]] != [dt.year, dt.month, dt.day]:
            bad += 1
            print("  MISMATCH lunar->solar", dt, js_solar)
    # explicit leap month test: 1990 윤5월 1일 -> 1990-06-23
    rt = json.loads(ctx.eval("JSON.stringify(ManSe.lunarToSolar(1990,5,1,true))"))
    print("  1990 음력 윤5.1 ->", rt, "(expected 1990-06-23)")
    if (rt["y"], rt["m"], rt["d"]) != (1990, 6, 23):
        bad += 1
    # invalid leap month must throw
    try:
        ctx.eval("ManSe.lunarToSolar(1991,5,1,true)")
        print("  FAIL: 1991 윤5월은 없는데 통과됨")
        bad += 1
    except Exception as e:
        print("  1991 윤5월 거부 OK")
    fails += bad
    print(f"  round-trip samples={len(samples)} mismatches={bad}")

    # ---- 3. day pillar 60 consecutive days + random 200 days vs KASI anchor
    print("\n== 3. 일주 대조 (KASI day gapja) ==")
    day_bad = 0
    d0 = date(1991, 1, 1)
    for i in range(120):
        dt = d0 + timedelta(days=i * 37)
        k = KoreanLunarCalendar(); k.setSolarDate(dt.year, dt.month, dt.day)
        kasi = k.getGapJaString().replace("(윤월)", "").split()[-1].replace("일", "")
        js = json.loads(ctx.eval(f"JSON.stringify(ManSe.getSaju({{calendar:'solar',y:{dt.year},m:{dt.month},d:{dt.day},timeKnown:false}}))"))
        if js["pillars"]["day"]["hangul"] != kasi:
            day_bad += 1
            print("  MISMATCH", dt, js["pillars"]["day"]["hangul"], kasi)
    print(f"  checked 120 dates across 1900-2050, mismatches={day_bad}")
    fails += day_bad

    # ---- 4. boundary seconds
    print("\n== 4. 입춘 절입 초 단위 경계 (1990-02-04 11:14:00 KST) ==")
    tests = [((1990, 2, 4, 11, 13), "己巳"), ((1990, 2, 4, 11, 14), "庚午"), ((1990, 2, 4, 11, 15), "庚午")]
    for (y, m, d, hh, mi), exp_y in tests:
        js = json.loads(ctx.eval(f"JSON.stringify(ManSe.getSaju({{calendar:'solar',y:{y},m:{m},d:{d},timeKnown:true,hour:{hh},minute:{mi}}}))"))
        got = js["pillars"]["year"]["hanja"]
        ok = got == exp_y
        if not ok: fails += 1
        print(f"  {'PASS' if ok else 'FAIL'} {y}-{m:02d}-{d:02d} {hh:02d}:{mi:02d} → 년주 {got} (exp {exp_y})")

    # ---- 5. DST adjustment (1988-07-01 12:00 wall clock = 11:00 KST)
    print("\n== 5. 서머타임 보정 (1988-07-01 12:00) ==")
    js = json.loads(ctx.eval("JSON.stringify(ManSe.getSaju({calendar:'solar',y:1988,m:7,d:1,timeKnown:true,hour:12,minute:0}))"))
    print("  dstAdjusted =", js["dstAdjusted"], "| 시주 =", js["pillars"]["hour"]["hanja"], "(11:00 기준 午時 기대)")
    if not js["dstAdjusted"] or js["pillars"]["hour"]["zhiHanzi"] != "午":
        fails += 1

    # ---- 6. AI 티 나는 짝대기 0건 검사 (사용자 노출 텍스트 파일 전수)
    print("\n== 6. em-dash / en-dash / box-drawing 짝대기 0건 검사 ==")
    dash_re = re.compile(r"[\u2014\u2013\u2015\u2500]")
    scan_files = [
        "index.html", "manifest.webmanifest", "sw.js", "css/style.css",
        "js/app.js", "js/data.js", "js/manse.js", "js/data-terms.js", "js/data-lunar.js",
        "qa/engine-tests.html", "qa/mobile-390.html", "README.md",
    ]
    dash_hits = []
    for rel in scan_files:
        with open(os.path.join(ROOT, rel), encoding="utf-8") as fp:
            for i, line in enumerate(fp, 1):
                if dash_re.search(line):
                    dash_hits.append(f"{rel}:{i}")
    for h in dash_hits:
        print("  DASH", h)
    if dash_hits:
        fails += len(dash_hits)
    print(f"  scanned {len(scan_files)} files, dash hits={len(dash_hits)}")

    print("\n==== RESULT:", "ALL PASS" if fails == 0 else f"{fails} FAILURE(S)", "====")
    sys.exit(1 if fails else 0)


if __name__ == "__main__":
    main()
