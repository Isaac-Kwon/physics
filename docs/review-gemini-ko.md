# Gemini review of the Korean text — what was applied, what needs a decision (2026-12-07)

Source: `docs/gemini_review.md` (exported memos, ~700 entries over 9 topic pages, 36 explainers, related cards, primers).
Applied by 10 parallel tracks, one commit per track (48d18b7 … f7e9836). `check-content` 0 errors; every changed
file was compared with the previous commit by script (memo anchors, `<Term>` ids, components, LaTeX, new numbers).

## Rules used
- en is the source of truth: Gemini's additions that en does not contain were left out (years such as "(2025년 기준)",
  ranges, extra detector details, "cosmic rays", "/√E", …). Language fixes were applied (번역투, 대명사, 시제, 조사 띄어쓰기,
  피동, English left in `experiment=` props, English `note:` texts of references → Korean).
- Established site terms kept (KPS glossary + earlier decisions): 표류, 정공, 맛깔/맵시/바닥 쿼크, 열량계, 궤적, 꼭짓점,
  사건, 시간 투영 상자, 되튐, 문턱, 띠틈, 공동, 철사 … Exceptions: 가스 for astrophysical gas, 표본 for a data sample.
- LAMPS / KoBRA / KNO status wording and Belle II dates unchanged in meaning.

## Real errors fixed along the way
- All languages: Walkthrough `also` printed "Same principle: Same principle:" (ATLAS pixel, ALICE ITS2/ITS3, HGTD).
- ko semiconductor detectors: 선속 used for "fluence" → 플루언스.
- ko detectors: quadrature sum said "제곱해서 더합니다" (no square root).
- ko ITS3: "downstream" translated as 아래쪽. ko KATRIN: m4 kink sentence. ko LEGEND: 중성미자 where en says antineutrino.
- ko observation: "electron pair" → 전자–양전자 쌍 (ko only, see below).

## Decisions for you
### Terms (Gemini proposes; not applied, site-wide choice)
- [ ] 표류 → 드리프트 (Gemini, ~40 times; KPS says 표류)
- [ ] 시간 투영 상자 → 시간 투영 검출기 / TPC; 뮤온 상자, 기체 상자 → … 검출기
- [ ] 문턱 → 문턱값; 띠틈 → 밴드갭; 꼭짓점 → 버텍스; 맵시 → 참 쿼크; 바닥 → 보텀 쿼크
- [ ] 빠진 / 잃어버린 / 사라진 운동량 (now mixed) — pick one; Gemini suggests 누락 운동량
- [ ] 읽기 vs 판독 (회로/칩/보드) — now mixed across pages
- [ ] 공동 → 공진기 (ADMX); 철사 → 와이어; 놋쇠 vs 황동; 고광도 vs 고휘도; 섞임 vs 혼합; 분광기 vs 분광계
- [ ] KoBRA/LAMPS: 사용자 실험 → 이용자 실험 (Gemini says this is RAON's own word — worth asking the RAON people)
- [ ] 광전음극 → 광음극; 빔 망원경 → 빔 텔레스코프; 브래그 봉우리 → 브래그 피크; 더블 쇼 → 더블 슈즈 (Double Chooz)

### Content in en (and it) that Gemini questioned — ko kept as en
- [ ] detectors: "two textbooks", but the references list three.
- [ ] observation: "electron pair" → "electron–positron pair" in en/it (ko already says 전자–양전자 쌍).
- [ ] heavy-ion: Bethe–Bloch "depends on speed, not on the mass alone" — it does not depend on the mass at all (β, charge).
- [ ] heavy-ion QCD box: "the force … grows into a linear potential" (force vs potential).
- [ ] neutrinos: "the chance … is of order 10⁻³⁸ cm²" is a cross section, not a chance (ko now says 반응 단면적).
- [ ] JUNO: the 2.2 MeV delayed flash is called "weaker" than the prompt one; not always true (prompt < ~2.2 MeV at low E).
- [ ] LEGEND: `<Term id="double-beta-decay-0nu">` sits on ordinary double-beta decay (en/it/ko).
- [ ] dual-readout: "50 % to 100 %" for today's hadron calorimeters has no /√E, unlike the 30 %/√E before it.
- [ ] semiconductor (6.23): fluences 10¹⁶ / 10¹³ have no unit in en; ko now writes cm⁻².

### Not reviewed by Gemini / not touched
- Figure labels (`src/i18n/ko/scenes-*.json`) and glossary entries — Gemini reviewed page text only.
- The uncommitted glossary / DarkSide `sipm` edits from 2026-12-05 in the working tree are someone else's; left as they are.
