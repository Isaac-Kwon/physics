# Signal to Data — 신호에서 데이터로

- 경로: `/{lang}/signal-to-data/`
- 장면 디렉터리: `src/scenes/signal-to-data/` (scene id 접두사 `sig.`)
- 종류: `tool` (검출기 페이지와 나란히, 스케일 축 밖). 표시 순서는 Detectors 바로 다음.
- 액센트: 로즈 `#ff7aa2` / 노랑 `#ffd36e` (light: `#c2255c` / `#8f5f00`)
- 출발점: 독자 피드백 (2026-11-27, Overall 8번째 항목) — "검출기 페이지는 방사선을 검출하는 여러 방식을 다루고, 그 신호를 어떻게
  가져와서 보고 싶은 것으로 만들어 저장하는지는 별도 페이지가 있어야 한다."
- 핵심 메시지: **"검출기가 보는 것은 입자가 아니라 히트다. 4천만 번의 교차 가운데 수천 번만 남고, 남은 히트를 입자로 다시 만든다."**
- 스케일 여정: 센서 하나의 펄스 (fC, ns) → 채널 수천 개 (ADC 값) → 교차 하나 (MB) → 1초의 흐름 (TB/s → GB/s) → 1년의 데이터 (PB) → 전 세계 그리드
- 다른 페이지와의 경계
  - 신호 유도(Shockley–Ramo), ENC 의 shaping-time 의존성: Semiconductor Detectors 페이지에 있음 → 링크만 (`../semiconductor-detectors/#mechanism`).
  - 상호작용, 검출기 층(양파 구조), 입자별 서명: Detectors 페이지 → 링크만 (`../detectors/`).
  - Detectors 페이지는 2026-11-29 W3-det-text 개편에서 trigger `levels`, `streaming` 스텝과 "Data volume" Deeper 를 빼고 이 페이지로 연결함.
    이 페이지가 다단계 트리거, 연속 읽기(ALICE Run 3), 전부 소프트웨어 트리거(LHCb Run 3), 데이터량 계산을 담당한다.

## 층별 구성
층 6개: `hook` (T0) → `pulse` (T1) → `digitize` (T2) → `trigger` (T3) → `reconstruction` (T3) → `storage` (T4). 읽기 약 15분.

### 1. Hook — `hook` · T0 · `sig.hook` (topic hero)
- `hits` 충돌 하나: 입자가 아니라 히트(점)와 열량계 에너지(막대)만.
- `pileup` 같은 교차의 약 40개 충돌을 더함 → 모든 히트가 같은 색 (어느 충돌 것인지 모름).
- `stream` 25 ns 마다 다음 교차, 초당 4천만 번.
- `keep` 교차 1만 번 = 250 µs 격자, 남는 것은 1개 정도 (1 : 13 000–40 000).
- BigNumber: ~40 TB/s (1 MB × 40 MHz). 실제 저장은 초당 수 GB.

### 2. 작은 펄스 — `pulse` · T1 · `sig.pulse`
센서 → 전하 증폭기 → 성형기 → 판별기 블록도 + 각 지점의 파형.
`current` (3.5 fC, 22 000 e⁻, 몇 ns) → `preamp` (Q/C_f = 35 mV 계단) → `shaper` (CR–RC², 봉우리 높이 ∝ Q) → `noise` (~1000 e⁻ rms, S/N ≈ 22) → `threshold` (5σ, 판별기 출력 0/1).
Deeper: CR–RC 해석식, 5σ 잡음 히트율 (10⁸ 채널에서 교차당 수십 개).

### 3. 펄스에서 숫자로 — `digitize` · T2 · `sig.digitize`
`sample` (25 ns 샘플링, 12비트) → `amplitude` (가중합 = 최적 필터, A → E) → `time` (TDC, 시간 어긋남 time walk, 봉우리 시각은 진폭과 무관) →
`pedestal` (채널마다 다른 기준값) → `zero-suppression` (문턱 위 채널만 주소와 함께) → `calibration` (시험 전하로 이득 맞춤, Z → ee 로 에너지 눈금).
Deeper: 최적 필터 공식, 양자화 잡음 Δ/√12, 다중 이득 (CMS 1/6/12).

### 4. 무엇을 남길까 — `trigger` · T3 · `sig.trigger`
`pipeline` (128칸 = 3.2 µs) → `level1` (FPGA, 거친 탑, 40 MHz → 100 kHz) → `building` (수백 개 읽기 보드 → 스위치 → 조립 노드) →
`farm` (코어 약 3만 개, 1–3 kHz 남김) → `funnel` (사건/s 와 바이트/s 로그 눈금) → `streaming` (레벨 1 없이 전부 읽기: ALICE, LHCb Run 3).
Deeper: 파이프라인 깊이, 실제 평균 교차율 ~30 MHz, 농장 크기 = R·t̄, 불감 시간 Rτ/(1+Rτ), 프리스케일.
맺음: 트리거는 측정의 일부, 효율을 측정해야 함.

### 5. 히트에서 입자로 — `reconstruction` · T3 · `sig.reconstruction` (Figure kind="simulated")
`hits` (정렬·교정 상수 적용) → `clusters` (전하 가중 중심) → `seeds` (가장 안쪽 세 점, 확대 ×6) → `tracks` (칼만 필터로 층마다 확장) →
`vertices` (옆에서 본 r–z: 주 충돌 + 파일업 꼭짓점, 2차 꼭짓점 확대) → `objects` (입자 흐름: 전자, 광자, 뮤온, 강입자, 제트, 빠진 운동량).
Deeper: 칼만 필터 예측/갱신 식.

### 6. 저장하고 나누고 분석하기 — `storage` · T4 · `sig.data-flow` (Figure kind="schematic")
`tiers` (RAW ~1 MB → 물리 객체 ~300 kB → 압축 ~40 kB → 최소 ~1.5 kB, ×10¹⁰ 사건/년) → `grid` (WLCG: Tier-0 CERN, Tier-1 10여 곳 — KISTI 대전, CNAF 볼로냐, Tier-2 ~160곳) →
`analysis` (두 광자 질량 히스토그램, 배경 + 봉우리; 시뮬레이션은 분포를 예측, 사건 1:1 비교가 아님 — 피드백 D6).
Deeper: 1년 데이터량, 전체 LHC ~100 PB/년, 그리드 ~1 EB, 유의성.
본문: HL-LHC (최대 200 파일업, 레벨 1 ~1 MHz / ~10 µs, CMS 레벨 1 에 궤적 정보), GPU, 실시간 분석, 머신러닝, CERN Open Data.

## 연계 (wave 4 에서 `connections.yaml` 에 추가 제안)
| from | to | 이유 |
|---|---|---|
| `detectors#design` | `signal-to-data#trigger` | 트리거와 데이터 흐름은 이 페이지에서 |
| `signal-to-data#pulse` | `semiconductor-detectors#mechanism` | 전류가 유도되는 원리, 잡음과 성형 시간 |
| `signal-to-data#hook` | `detectors#measurement` | 신호가 생기는 물리 |
| `signal-to-data#reconstruction` | `heavy-ion#detection` | ALICE 의 연속 읽기와 궤적 재구성 |
| `semiconductor-detectors#zoo` | `signal-to-data#pulse` | 픽셀 칩의 증폭기·판별기 다음 단계 |
현재 MDX 는 Bridge 대신 상대 링크(`../detectors/`, `../semiconductor-detectors/#mechanism`)만 씀.

## 출처
Kolanoski & Wermes (2020), Spieler (2005), Leo (1994), CMS trigger (JINST 12 P01020), CMS particle flow (JINST 12 P10003), WLCG, CERN Open Data.
