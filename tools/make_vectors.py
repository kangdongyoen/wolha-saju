#!/usr/bin/env python3
"""Generate independent expected values (교차 검증 벡터) for the 월하사주 engine.

Expected year/month pillars : lunar_python (6tail, MIT) EightChar fed at
  *Beijing time* = KST − 1h (lunar_python's solar-term table is UTC+8).
Expected day/hour pillars   : lunar_python at KST with sect=1
  (晚子時 → next day's day pillar; matches Korean 23:00 자시 관법).
Second independent day check: korean_lunar_calendar.KoreanLunarCalendar.getGapJaString()
  (KASI-based lunar table; day gapja anchored independently).
"""
import json
import os
from datetime import datetime, timedelta

from korean_lunar_calendar import KoreanLunarCalendar
from lunar_python import Solar

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# (case id, input dict, Korean source note)
CASES = [
    ("1991-10-03 14:30 (기준 생일)", dict(calendar="solar", y=1991, m=10, d=3, timeKnown=True, hour=14, minute=30, gender="m"),
     "manseryeok.kr/1991 일진 丙午·음력 8.26 / sajugil 1991 입춘 17:08:24 KST"),
    ("1990-02-03 12:00 (입춘 전)", dict(calendar="solar", y=1990, m=2, d=3, timeKnown=True, hour=12, minute=0, gender="f"),
     "manseryeok.kr/1990 일진 己亥 / 입춘 1990-02-04 11:14:00 KST 전"),
    ("1990-02-04 11:00 (입춘 1시간 전)", dict(calendar="solar", y=1990, m=2, d=4, timeKnown=True, hour=11, minute=0, gender="m"),
     "입춘 11:14:00 KST 직전 → 己巳년 丁丑월"),
    ("1990-02-04 12:00 (입춘 후)", dict(calendar="solar", y=1990, m=2, d=4, timeKnown=True, hour=12, minute=0, gender="m"),
     "입춘 11:14:00 KST 직후 → 庚午년 戊寅월"),
    ("1990-02-05 12:00 (입춘 다음날)", dict(calendar="solar", y=1990, m=2, d=5, timeKnown=True, hour=12, minute=0, gender="m"),
     "manseryeok.kr/1990 일진 辛丑"),
    ("1991-10-03 23:30 (자시)", dict(calendar="solar", y=1991, m=10, d=3, timeKnown=True, hour=23, minute=30, gender="m"),
     "자시 23:00 이후 → 일주 다음 날 丁未, 시주 庚子"),
    ("1992-02-04 22:30 (입춘 17분 전·해시)", dict(calendar="solar", y=1992, m=2, d=4, timeKnown=True, hour=22, minute=30, gender="f"),
     "1992 입춘 22:47:24 KST 전 → 辛未년 辛丑월"),
    ("1992-02-04 23:10 (입춘 후·자시)", dict(calendar="solar", y=1992, m=2, d=4, timeKnown=True, hour=23, minute=10, gender="f"),
     "1992 입춘 22:47:24 KST 후 → 壬申년 壬寅월 + 자시 일주 전환"),
    ("1990 음력 윤5월 1일 12:00", dict(calendar="lunar", y=1990, m=5, d=1, leap=True, timeKnown=True, hour=12, minute=0, gender="m"),
     "manseryeok.kr/1990 6/23 己未(윤5.1) → 양력 1990-06-23"),
    ("2024-02-10 12:00 (설날)", dict(calendar="solar", y=2024, m=2, d=10, timeKnown=True, hour=12, minute=0, gender="f"),
     "2024 입춘 후 甲辰년 / 음력 1.1"),
    ("1991-10-03 시간 모름", dict(calendar="solar", y=1991, m=10, d=3, timeKnown=False, hour=None, minute=0, gender="m"),
     "시간 모름 → 시주 제외 6글자 辛未 丁酉 丙午"),
]


def lunar_python_pillars(c):
    # year/month: feed Beijing time (KST − 1h)
    if c["calendar"] == "lunar":
        from lunar_python import Lunar
        s = Lunar.fromYmdHms(c["y"], -c["m"] if c.get("leap") else c["m"], c["d"], 12, 0, 0)
        # convert to solar first
        sol = s.getSolar()
        y, m, d = sol.getYear(), sol.getMonth(), sol.getDay()
    else:
        y, m, d = c["y"], c["m"], c["d"]
    if c["timeKnown"]:
        dt = datetime(y, m, d, c["hour"], c["minute"])
    else:
        dt = datetime(y, m, d, 12, 0)
    bj = dt - timedelta(hours=1)
    s_bj = Solar.fromYmdHms(bj.year, bj.month, bj.day, bj.hour, bj.minute, 0)
    ec_bj = s_bj.getLunar().getEightChar()
    year_gz = ec_bj.getYear()
    month_gz = ec_bj.getMonth()
    # day/hour: feed KST directly with sect=1
    s_kst = Solar.fromYmdHms(dt.year, dt.month, dt.day, dt.hour, dt.minute, 0)
    ec_kst = s_kst.getLunar().getEightChar()
    ec_kst.setSect(1)
    day_gz = ec_kst.getDay()
    hour_gz = ec_kst.getTime() if c["timeKnown"] else None
    return year_gz, month_gz, day_gz, hour_gz


def korean_calendar_day(c):
    if c["calendar"] == "lunar":
        # convert lunar->solar via korean_lunar_calendar
        k = KoreanLunarCalendar()
        ok = k.setLunarDate(c["y"], c["m"], c["d"], c.get("leap", False))
        if not ok:
            return None, None
        sy, sm, sd = k.solarYear, k.solarMonth, k.solarDay
    else:
        sy, sm, sd = c["y"], c["m"], c["d"]
    k = KoreanLunarCalendar()
    k.setSolarDate(sy, sm, sd)
    gap = k.getGapJaString()  # e.g. "신미년 정유월 병오일"
    day = gap.replace("(윤월)", "").split()[-1].replace("일", "")
    return (sy, sm, sd), day


def main():
    out = []
    for name, c, note in CASES:
        y, mo, d, h = lunar_python_pillars(c)
        solar, kday = korean_calendar_day(c)
        out.append({
            "name": name,
            "input": c,
            "expected": {"year": y, "month": mo, "day": d, "hour": h},
            "korean_calendar": {"solar": solar, "day_hangul": kday},
            "source": note,
        })
        print(f"{name:38s} -> {y} {mo} {d} {h}  | KASI day: {kday} | solar {solar}")
    path = os.path.join(ROOT, "tests", "test_vectors.json")
    with open(path, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=2)
    print("wrote", path)


if __name__ == "__main__":
    main()
