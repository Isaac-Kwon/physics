# Neutrinos — 중성미자 검출기의 검출 방법

- 경로: `/{lang}/neutrinos/`
- 장면 디렉터리: `src/scenes/neutrinos/`
- 스케일 여정: 태양 (10¹¹ m) → 지구를 관통 → 검출기 탱크 → 단일 상호작용 꼭짓점
- 액센트: 체렌코프 블루
- 핵심 메시지: **"거의 아무것과도 반응하지 않는 입자를 잡으려면, 거대한 질량과 끝없는 인내, 그리고 아주 영리한 신호가 필요하다."**

## 층별 구성
층 5개: `hook` (T0) → `ghost` (T1) → `sources` (T2) → `detection` (T3) → `frontier` (T4)

### 1. Hook — `hook` · T0
- 비주얼: 화면을 가로지르는 무수한 희미한 선들이 손(또는 지구)을 그대로 관통 (P1)
- 숫자 (P4): 지구에서 태양 중성미자 플럭스 **≈ 6.5 × 10¹⁰ /cm²/s** — "지금 당신의 엄지손톱을 매초 약 600억 개가 지나간다"
- 후속: 그중 평생 동안 당신 몸에서 반응하는 것은 ~1개 정도

### 2. 유령 입자 — `ghost` · T1
- Primer `standard-model` (렙톤의 자리)
- Pauli 의 "필사적인 해결책" (1930) — 베타 붕괴의 에너지 보존 문제
- 전하 없음, 약한 상호작용만, 질량은 거의 0 (하지만 0은 아님!)
- **세 가지 맛 (νₑ, ν_μ, ν_τ)** 과 **진동** — 맛이 날아가는 동안 바뀐다
  - 위젯(P5): 거리 L / 에너지 E 슬라이더 → 맛 확률 그래프 (2-flavor → 3-flavor)
  - 태양 중성미자 문제 (Homestake 의 1/3 결손) → SNO / Super-K 로 해결 → 2015 노벨상
- Deeper: P(ν_α→ν_β) = sin²2θ · sin²(1.27 Δm² L / E)

### 3. 어디서 오고, 어떻게 반응하는가 — `sources` · T2
- 반응 방식 부분이 Primer `weak-interaction` 의 원본
- **출처 지도** (P6 가로 갤러리, 에너지 축 위에 배치): 우주배경 중성미자 (meV) · 지구중성미자 · 원자로 (MeV) · 태양 · 초신성 (SN 1987A) · 대기 (GeV) · 가속기 빔 · 천체물리 (PeV 이상)
- **반응 방식**: 
  - 하전류 (CC): ν 가 짝 하전 렙톤으로 변신 → 맛을 알 수 있다
  - 중성류 (NC): ν 가 에너지만 남기고 떠남 → 맛 무관
  - 탄성 산란, 역베타붕괴, 결맞음 핵 산란 (CEvNS)
- 단면적의 작음 (GeV 에서 ~10⁻³⁸ cm²) → "검출기 크기 = 수 킬로톤 ~ 1 km³"

### 4. 검출 방법 카탈로그 — `detection` · T3
이 페이지의 중심. 각 방법 = 하나의 핀 고정 장면 (P1), "이 신호가 어떻게 생기는가" 를 분해.
방법 앞에 해당 Primer 삽입: 물 체렌코프 ← `cherenkov`, 액체 섬광체 ← `scintillation`, LArTPC ← `tpc`. 방법 소개 전에 `underground-lab`.

각 방법은 Detection Walkthrough (P9, PLAN §3.5) 형식: ① 무엇을 → ② 신호가 생기기까지 (3–5 단계 원리도) → ③ 읽어내는 것 → ④ 핵심 트릭. 대표 실험 하나가 그림의 주인공이고, 같은 원리의 실험은 한 줄로만.

**A. 방사화학 — 원자를 세다** (대표: Homestake · 같은 원리: GALLEX/GNO (LNGS), SAGE)
- ② 지하 거대 탱크의 세정액 → 중성미자가 염소 원자핵 하나를 아르곤으로 바꿈 → 몇 주 동안 모인 아르곤 원자 수십 개를 화학적으로 뽑아냄 → 방사성 붕괴로 하나씩 셈
- ③ 몇 개가 왔는가 (방향·시간은 모름)
- ④ 트릭: 수백 톤 속 원자 수십 개를 찾아내기 — "모래사장에서 특정 모래알 찾기" 숫자 연출

**B. 물 체렌코프 — 빛의 고리** (대표: Super-Kamiokande · 같은 원리: Hyper-K) — Wave 3: 3D, 끌어서 회전 (W3-nu-3d)
- ② 중성미자가 물속 원자와 반응 → 빠른 하전 입자 생성 → 물속 빛의 속도보다 빨라 **원뿔 모양의 빛** (Primer `cherenkov`) → 벽의 광센서에 **고리** 로 찍힘
- ③ 고리의 위치·크기 → 방향과 에너지, 고리의 모양 → 입자 종류
- ④ 트릭: 뮤온은 **선명한 고리**, 전자는 샤워 때문에 **번진 고리** → 중성미자의 맛을 구별 — 위젯 `RingClassifier` "고리 맞히기" (탱크 전개도 위)
- Deeper: 체렌코프 각 cos θ = 1/(nβ), 물에서 ~42°

**C. 액체 섬광체 + 역베타붕괴 — 두 번 깜빡이면 진짜** (대표: JUNO · 같은 원리: RENO (한국), Daya Bay, KamLAND)
- ② 원자로의 반중성미자가 양성자와 반응 → 양전자 + 중성자 → 양전자가 즉시 섬광 (첫 번째 빛, Primer `scintillation`) → 중성자가 잠시 돌아다니다 원자핵에 잡히며 두 번째 빛
- ③ 첫 번째 빛의 밝기 → 중성미자 에너지
- ④ 트릭: **지연 일치** — 정해진 시간 간격으로 같은 자리에서 두 번 깜빡여야 진짜. 우연한 배경은 이렇게 짝지어지기 어렵다 — 위젯 `IbdCoincidence` (시간 창을 조절하면 배경이 사라지는 체험, 오실로스코프 화면)

**D. 액체 아르곤 TPC — 전자 사진기** (대표: DUNE · 같은 원리: ICARUS (Rubbia, LNGS 에서 시작), MicroBooNE)
- ② 반응에서 나온 입자들이 아르곤을 전리 → 전자들이 전기장을 따라 몇 m 를 표류 → 끝의 와이어 평면들에 도착 (Primer `tpc`) → 와이어 위치 + 도착 시간 = 3D 궤적
- ③ 거품상자 사진처럼 세밀한 **반응 전체의 그림** — 어떤 입자들이 어디로 나갔는지
- ④ 트릭: 아르곤이 매우 순수해야 전자가 몇 m 를 잃어버리지 않고 표류한다 — 와이어 신호(2D) → 3D 궤적으로 재구성되는 장면

**E. 중성미자 망원경 — 바다와 얼음을 검출기로** (대표: IceCube (남극) · 같은 원리: KM3NeT (지중해), Baikal-GVD) — Wave 3: 3D, 끌어서 회전 (W3-nu-3d)
- ② 자연의 물·얼음 속에 광센서를 매단 줄 수백 개 → 고에너지 중성미자가 만든 뮤온이 지나가며 체렌코프 빛 → 각 센서에 빛이 도착한 **시간 순서**
- ③ 도착 시간의 순서 → 날아온 **방향**, 빛의 총량 → 에너지
- ④ 트릭: 지구 아래쪽에서 올라오는 뮤온만 보면 우주선 뮤온 배경이 사라진다 (지구가 방패) — 센서 격자 위 시간 색 그라데이션 애니메이션

**F. CEvNS — 작은 검출기의 역설** (대표: COHERENT)
- ② 중성미자가 원자핵 전체를 한꺼번에 살짝 밈 → 아주 작은 되튐 → 극저잡음 검출기가 미세한 신호를 잡음
- ③ 되튐 에너지 (아주 작음)
- ④ 트릭: 원자핵 전체와 "결맞게" 반응해 확률이 크게 높아짐 → 킬로그램급 검출기로도 가능. 그러나 그 작은 되튐이 암흑물질 신호와 닮았다 → Bridge: Dark Matter (neutrino fog)

### 5. 열린 질문과, 그 질문을 위해 만든 실험들 — `frontier` · T4
(Wave 3 개편: 피드백 N1 실험 세팅, N4 AMoRE/CUPID, N5 비활성 중성미자(sterile neutrino))

1. **열린 질문** (`nu.frontier`: `mass-ordering`, `cp`, `absolute-mass`, `majorana`) — 질문만 짧게. 실험 이름은 다음 장면으로 옮김.
   절대 질량에 우주론 한계 추가 (DESI + CMB 2025, Σm ≲ 0.07 eV, 모형 의존).
2. **한 질문, 한 실험 세팅** (새 장면 `nu.setups`, 한 스텝 = 한 슬라이드, 8개):
   모든 세팅을 같은 띠 그림 위에 그림 — 왼쪽 선원(source), 오른쪽 검출기, 그 사이 거리 (로그 축 1 m ~ 10²⁶ m), 오른쪽 끝에 표적 질량 막대, 아래에 "이 실험이 실제로 재는 것" 개략 그래프.
   - `reactor` 원자로 · 중간 거리 52.5 km · JUNO 액체 섬광체 2만 t · 역베타붕괴 · ν̄ₑ 사라짐 스펙트럼의 잔물결 → **질량 순서**
   - `beam` 가속기 빔 · 근거리 검출기 + 원거리 검출기 (T2K 295 km, NOvA 810 km, DUNE 1300 km) · ν_μ→νₑ 나타남, ν 와 ν̄ 비교 → **CP 위반**
   - `atmospheric` 대기 중성미자 · 15 km ~ 13,000 km 를 한꺼번에 · Super-Kamiokande 물 5만 t · 1998 년 위에서 오는 것 대비 아래에서 오는 ν_μ 약 절반 결손 → 진동 발견, 태양·초신성
   - `l-over-e` 요약: 거리–에너지 로그 평면에서 진동 실험이 첫 진동 극대의 대각선 두 줄 (큰 Δm², 작은 Δm²) 위에 줄 섬. 짧은 거리의 세 번째 점선 대각선 = 비활성 중성미자 탐색 영역 (LSND, MiniBooNE)
   - `telescope` 우주 · 수십억 광년 · IceCube 얼음 1 km³ · 방향과 에너지 → **고에너지 천체 선원**
   - `cevns` 파쇄 중성자원(SNS) 펄스 60 Hz · 20 m · CsI 15 kg · 펄스 사이에 배경 측정 → **표준모형 검증**
   - `tritium` KATRIN · 중성미자를 잡지 않음 · 70 m 빔라인, 지름 10 m 분광기 · 18.6 keV 끝점 근처 전자 스펙트럼 → **절대 질량**
   - `double-beta` 거리 0: 붕괴하는 원자핵 = 검출기 · ⁷⁶Ge 2039, ¹³⁶Xe 2458, ¹³⁰Te 2527, ¹⁰⁰Mo 3034 keV 와 ²⁰⁸Tl 2615 keV 감마선 → **마요라나 입자인가?**
3. Deeper: 비활성 중성미자 — 약한 상호작용조차 없음, 섞임(mixing)으로만 드러남; LSND·MiniBooNE·원자로·갈륨 이상 현상; 2025 년 현황 (STEREO/PROSPECT/DANSS, MicroBooNE 은 eV 규모 해석에 불리, 갈륨 이상은 미해결, KATRIN 한계); keV 규모는 암흑물질 후보 (Dark Matter 페이지).
4. **0νββ — 게르마늄** (Walkthrough `nu.dbd-spectrum`, 대표 LEGEND): 기존 그대로 (붕괴 → 원천=검출기 → 에너지 합 → 스펙트럼 → 분해능). 위젯 `DbdSpectrum`, Bridge → Semiconductor.
5. **0νββ — 극저온 섬광 볼로미터** (새 Walkthrough `nu.bolometer-3d`, 대표 AMoRE 와 CUPID, 3D 회전 가능):
   - `tower` 목표: ¹⁰⁰Mo, 온도계로 측정. 10 mK 희석 냉동기(cryostat) 안 결정 탑 (CUPID 기준선: 57 탑 × 14 층 × 2 = 1,596 개 Li₂¹⁰⁰MoO₄)
   - `crystal` 결정 하나 + 얇은 Ge 광검출기 + 센서. 열용량 ∝ T³ → 수 MeV 로 약 10⁻⁴ K 상승. CUPID: NTD-Ge 서미스터 / AMoRE: 금속 자기 열량계(MMC, metallic magnetic calorimeter) + SQUID
   - `event` 두 전자가 수 mm 안에 멈춤 → 열 펄스 (느림) + 섬광 (광검출기의 작은 열 펄스)
   - `spectrum` 판독: 열 = 두 전자 에너지 합, 3 MeV 에서 5–10 keV. Q = 3034 keV 는 ²⁰⁸Tl 2615 keV 위 → 감마 배경이 급감, 남는 것은 표면 알파
   - `light-heat` 트릭: 빛/열 비 — 알파는 빛이 약 1/5 → 두 띠로 분리, 알파 99.9% 이상 제거 (CUPID-Mo). CUPID 의 "PID" 
   - 표: AMoRE-II (예미랩, 정선, 약 1000 m, ¹⁰⁰Mo 약 100 kg, MMC, 2025 년 단계적 설치 중) vs CUPID (LNGS, CUORE 냉동기 재사용, ¹⁰⁰Mo 약 240 kg, NTD-Ge, 준비 중); 이전 단계 AMoRE-Pilot·AMoRE-I (양양, 700 m, CaMoO₄·Li₂MoO₄), CUORE·CUPID-Mo (모단)
   - Deeper: 10 mK 결정이 민감한 온도계인 이유 (디바이 모형 C ∝ T³, ΔT = E/C), 단점: 느린 펄스와 ¹⁰⁰Mo 2νββ 의 파일업(pile-up)
6. Deeper: 반감기 한계의 의미 (¹⁰⁰Mo 한계 수 × 10²⁴ 년 추가)
7. 고에너지 천체 중성미자 (`cosmic`), 초신성 조기 경보 SNEWS (`snews`)
8. 요약 표: 질문 · 세팅 · 실험 (2025 기준) — 질량 순서, CP, 절대 질량, 마요라나, 비활성 중성미자, 표준모형 검증, 고에너지 선원

## 장면 / 상태
- `nu.flux` — `sun`, `earth-transit`, `body`
- `nu.oscillation` — 위젯 연동
- `nu.sources` — 에너지 축 갤러리
- `nu.radiochem`, `nu.water-cherenkov`, `nu.ibd`, `nu.lartpc`, `nu.neutrino-telescope`, `nu.cevns` — 방법별 P9 장면, 각각 `what`, `steps…`, `readout`, `trick` 상태
- `nu.dbd-spectrum` — `decay`, `source-detector`, `sum-energy`, `spectrum`, `resolution`
- `nu.setups` (Wave 3, 새) — `reactor`, `beam`, `atmospheric`, `l-over-e`, `telescope`, `cevns`, `tritium`, `double-beta`
- `nu.bolometer-3d` (Wave 3, 새, 3D) — `tower`, `crystal`, `event`, `spectrum`, `light-heat`

## 위젯
- `OscillationExplorer` (L/E, 혼합각)
- `RingClassifier` (μ-like vs e-like)
- `IbdCoincidence` (시간 창 조절 → 배경 감소 체험)

## 대표 수치 (`src/data/`, 자릿수 수준)
- 지구에서 태양 중성미자 플럭스: ~10¹¹ /cm²/s (손톱 크기면 초당 수백억 개)
- 상호작용 단면적: GeV 에서 ~10⁻³⁸ cm²
- 검출기 규모: 수 kt (Super-K ~50 kt, JUNO ~20 kt) ~ 1 km³ (IceCube)
- 물에서의 체렌코프 각: ~42°
- 역베타붕괴 지연 시간: 수십 ~ 수백 μs
- 실험 목록: 이름, 위치, 방식, 대략적 크기만 (지도/갤러리용)

## 그래프 (모두 개략도)
- 진동 확률: 2-맛 공식으로 계산한 함수 그래프 (혼합각·Δm² 는 대략적 값)
- 출처별 에너지 스펙트럼: 에너지 축 위 위치만 나타내는 개형
- 0νββ: 연속 스펙트럼 끝의 작은 피크 개형

## 참고 자료
작성 근거 (저자용, 개념 확인)
- PDG Review: "Neutrino Mixing"
- Super-Kamiokande (1998), SNO (2002), RENO (2012), KM3NeT (Nature, 2025)

더 읽을거리 (독자용, 학부 수준 — 최종 선정 필요)
- 입자물리 입문 교재의 중성미자 장 (예: D. Griffiths, *Introduction to Elementary Particles*; M. Thomson, *Modern Particle Physics*)
- 2015 노벨 물리학상 대중용 해설 (nobelprize.org)

## 연계 (PLAN §2.5)
- **삽입하는 Primer**: `standard-model` (`ghost`), `underground-lab` · `cherenkov` · `scintillation` · `tpc` (`detection`)
- **이 페이지가 원본인 Primer**: `weak-interaction` (`sources` 의 반응 방식 요약)
- **Bridge (나가는 연결)**
  - `detection` (체렌코프 · 섬광 원리) → Detectors `#interactions`
  - `detection` (CEvNS) → Dark Matter `#frontier` (neutrino fog)
  - `frontier` (LEGEND, HPGe) → Semiconductor `#zoo`
- **공유 장면 · 위젯**: `shared.tpc` (액체 아르곤 버전) — 체렌코프 블루 테마
- **Related Topics**: Dark Matter, Detectors
- **자기 완결 체크**: 여섯 가지 검출 방법이 각각 Primer 하나로 이해되는가?
