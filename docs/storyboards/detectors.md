# Detectors — 검출기의 기본 원리

- 경로: `/{lang}/detectors/`
- 장면 디렉터리: `src/scenes/detectors/`
- 스케일 여정: 거대한 범용 검출기 (수십 m) → 층 하나 → 물질 속 입자 하나의 경로 → 원자 하나의 이온화
- 액센트: 시안 / 화이트
- 핵심 메시지: **"입자를 관측한다는 것은 입자가 물질과 상호작용하게 하고, 그 변화를 기록하는 것이다."**
- 성격: 그 자체로 완결된 독립 토픽 ("보이지 않는 것을 보는 기술"). 다른 페이지의 선수 과목이 아니다.
  다만 여러 Primer 의 **원본** 이므로, 이 페이지의 해당 내용이 바뀌면 Primer 도 함께 갱신한다.
- 앞뒤 페이지 (wave 3): **앞** = `observation` (왜 입자를 검출하는가: 궁금한 것은 입자를 만든 상호작용; "관측" 의 정의),
  **뒤** = `signal-to-data` (신호 판독 · 디지털화 · 트리거 · 재구성 · 저장). 이 페이지는 둘을 반복하지 않고 링크만 한다
  (MDX 에서 상대 링크 `../observation/`, `../signal-to-data/`).

## 층별 구성
층 6개: `hook` (T0) → `history` (T1) → `interactions` (T2) → `measurement` (T3) → `stack` (T3, wave 3 신설) → `design` (T4)

### 1. Hook — `hook` · T0
- 비주얼: 어둠 속 한 점에서 궤적 다발이 터져 나옴 (이벤트 디스플레이), 그 뒤로 거대한 검출기 실루엣 (P1)
- 문장 (wave 3, 피드백 D3): "무언가를 관측한다는 것은? 컵이 보이는 것은 컵에서 튕긴 빛이 눈에 흡수되기 때문이다. 모든 관측은
  두 대상의 상호작용이 남긴 기록이다." → "입자도 마찬가지. 물질과 상호작용한 곳에서만 보인다. 선은 그 점들을 이은 것이지 입자 자체가 아니다."
  → "무엇을 지을지는 무엇을 알고 싶은지(위치, 운동량, 에너지, 종류)에 달렸다."
- 이어서 한 문단: "궁금한 것은 대개 입자가 아니라 입자를 만든 충돌·붕괴다 → `observation` 페이지. 이 페이지는 *어떻게* 관측하는가."
  (이전 문장 "입자는 너무 작아서 볼 수 없다…" 는 폐기)

### 2. 흔적의 역사 — `history` · T1
P6 가로 갤러리, 연대기:
- 섬광 스크린 (Rutherford, 1909) — 눈으로 깜빡임 세기
- **안개상자** (Wilson, 1911) — 과포화 증기 속 물방울 궤적. 양전자 (1932), 뮤온 (1936) 발견
- 원자핵 건판 — 파이온 발견 (1947)
- **거품상자** (Glaser, 1952) — 수많은 공명 입자, 중성류 (Gargamelle, CERN 1973)
- 와이어 체임버 (Charpak, 1968) → **전자 검출기 시대**: 사진이 아니라 데이터
- 실리콘, 결정 열량계, 거대 하이브리드 검출기 (오늘)
- 인터랙션 아이디어: 집에서 만드는 안개상자 (우주선 뮤온) 짧은 영상/시뮬레이션

### 3. 물질과의 상호작용 (모든 검출의 출발점) — `interactions` · T2
Primer 원본: `ionization` (1번), `cherenkov` (6번).
P2 sticky + steps, 오른쪽에 "물질 블록과 입자 하나" 장면.
1. **하전 입자: 이온화** — 원자 전자를 떼어내며 조금씩 에너지 잃음
   - 위젯(P5): Bethe–Bloch 곡선 — 운동량 슬라이더, 입자 종류(π, K, p, e) 선택 → MIP 지점, 상대론적 상승
   - Landau 분포 (긴 꼬리) 간단 소개
2. **전자: 제동복사(bremsstrahlung)** — 복사 길이 X₀
3. **광자: 세 가지 운명** — 광전효과 (저에너지) / 콤프턴 산란 / 쌍생성 (>1.022 MeV) → 에너지에 따른 우세 영역 그래프
4. **샤워** — 전자기 샤워 (e → γ → e⁺e⁻ → …) 의 분기 애니메이션, 하드론 샤워는 더 크고 불규칙
5. **중성 입자** — 중성자 (핵 반응), 중성미자 (거의 아무것도 안 함 → Bridge: Neutrinos)
6. **체렌코프 · 전이 복사** — 속도에 대한 문턱 현상

### 4. 흔적을 신호로, 신호를 물리량으로 — `measurement` · T3
Primer 원본: `scintillation`, `tpc`, `magnetic-tracking`, `particle-id`. 삽입: `silicon-sensor`, `standard-model` (입자별 서명 앞).

**신호 변환 3가지**:
- 이온화 전하 수집 (기체: 비례/와이어/TPC, **반도체** — Primer `silicon-sensor` → Bridge: Semiconductor)
- 섬광 → 광센서 (PMT, SiPM)
- 체렌코프 빛 → 광센서

**측정하는 4가지 양**:
| 양 | 방법 | 시각화 |
|---|---|---|
| 궤적 · 운동량 | 자기장 속 휘어짐: p [GeV/c] = 0.3 · B [T] · R [m] | 위젯: B 와 p 조절 → 궤적 곡률, 부호로 전하 판별 |
| 에너지 | 열량계: 입자를 완전히 멈춰 모든 에너지를 흡수 | 샤워가 블록 안에서 쌓이는 히트맵 |
| 입자 식별 (PID) | dE/dx, 비행 시간(TOF), 체렌코프 각, 전이복사 | 같은 운동량, 다른 질량 → 다른 신호 |
| 시간 | 빠른 신호, 수십 ps 정밀도 | 시계 비유 |

- 신호 변환 뒤: "펄스가 그 다음 어떻게 되는지는 `signal-to-data` 페이지" 한 문장.
- 층의 끝: 각 도구는 일부 입자에 대해서만 한 가지 질문에 답한다 → 다음 층.
- (양파 구조 · 입자별 서명 · 뮤온 워크스루는 wave 3 에서 `stack` 층으로 이동)

### 5. 검출기는 왜 층으로 쌓이는가 — `stack` · T3 (wave 3 신설, 피드백 D1)
- **왜 나눌 수밖에 없나** (도입 두 문단): 입자마다 상호작용이 다르다 — 하전 vs 중성 (이온화 유무), 가벼운 전자 (제동복사) vs 무거운 뮤온
  (거의 복사 안 함), 강한 상호작용 하는 하드론 (λ_I 는 X₀ 의 10–30배), 철 수 m 를 뚫는 뮤온, 거의 모든 것을 통과하는 중성미자.
  한 가지 물질로 전부를 잴 수 없다. 그리고 하나를 재면 다른 것을 망친다: 모든 물질은 입자를 산란시키고, 열량계는 입자를 파괴한다
  → 층의 순서가 정해진다. (Primer `standard-model` 삽입)
- **평면 스택 (`det.planar-stack`, P2)**: 원통 검출기를 먼저 보여주지 않는다. 왼쪽에서 한 방향으로 입사하는 입자 6종 (e, γ, μ, π⁺, n, ν),
  알고 싶은 물리량에 따라 요소를 하나씩 추가:
  1. `one-block` 두꺼운 블록 하나 → 총 에너지 하나만 알 수 있음
  2. `tracker` 위치/방향 → 얇은 추적 평면
  3. `magnet` 운동량·전하 → 자기장 (트래커가 먼저: 입자가 온전할 때)
  4. `ecal` 에너지 (e, γ) → 전자기 열량계 (~25 X₀, 파괴적이라 트래커 뒤)
  5. `hcal` 에너지 (하드론) → 하드론 열량계 (수 λ_I), 중성자가 처음으로 보임
  6. `identity` 종류 → 속도 측정 층 (체렌코프/TOF, 운동량과 함께 질량) + 철 흡수체 뒤 뮤온 체임버
  7. `hermetic` 빠져나간 것 → 빈틈을 막아 운동량 불균형으로 중성미자 추정 → 평면 스택을 충돌점 둘레로 말아 원통으로
- 그 다음에야 **실제 양파 구조** (`det.onion`: `assembled`, `vertex`, `magnet`) — 꼭짓점 검출기, 자석 위치 (CMS: 열량계 밖 솔레노이드, ATLAS: 안쪽 얇은 솔레노이드 + 바깥 토로이드)
- "스택을 거꾸로 읽기": **입자별 서명** (`det.signatures`) + 위젯 `ParticleSignatures` (퀴즈) → 뮤온 워크스루 (ATLAS)

### 6. 실제 검출기를 설계한다는 것 — `design` · T4
- **분해능의 트레이드오프**: 운동량 분해능 개략도 (레버 암, 자기장, 점 정밀도; 고운동량일수록 나빠짐), 물질량 vs 신호, 판독 속도 vs 전력 vs 냉각, 방사선 내성, 비용
- **트리거** 한 스텝 (`det.trigger` `rate`): 40 MHz → kHz, 검출기 일부(열량계·뮤온)는 빠르고 거칠게 읽히도록 설계된다. 단계별 트리거,
  연속 판독(ALICE Run 3), 데이터량 계산은 `signal-to-data` 페이지로 이동
- **시뮬레이션** (`det.simulation` `transport`, `digitize`): 생성기 → Geant4 → 전자회로 모델
- **시뮬레이션과 데이터의 비교** (`det.sim-compare`, 피드백 D6): 사건 1:1 비교가 아니다.
  1. `reconstruct` 시뮬레이션·실제 사건 모두 같은 재구성 소프트웨어
  2. `distribution` 많은 사건에 대한 관측량 분포 (데이터 점 + 오차 막대 vs 과정별로 쌓은 시뮬레이션 예측)
  3. `tune` 조절 가능한 변수 (에너지 스케일, 분해능, 정렬, 물리 모형) 를 제어 표본 (Z 보손 질량 피크) 에 맞춤, 남는 것은 계통 오차
  4. `signal` 그 뒤에 신호 영역을 연다 (블라인드): 효과 없는 예측과 맞는가, 효과가 필요한가 → 여기서는 효과 없음 → 상한도 결과
- 미래: 타이밍 검출기 (4D 트래킹), 머신러닝 재구성
- 끝: `signal-to-data` 로 이어지는 링크

## 장면 / 상태
- `det.hook` — `dark`, `burst`, `detector`
- `det.history` — 시대별 갤러리
- `det.matter-block` — `ionization`, `brems`, `photon-pe`, `photon-compton`, `photon-pair`, `em-shower`, `had-shower`, `neutral`, `cherenkov`, `scintillation`
- `det.planar-stack` (신설) — `one-block`, `tracker`, `magnet`, `ecal`, `hcal`, `identity`, `hermetic`
- `det.onion` — `assembled`, `vertex`, `magnet` 사용
- `det.signatures` — 입자별 상태
- `det.sim-compare` (신설) — `reconstruct`, `distribution`, `tune`, `signal`
- 상세 명세: `docs/scenes/detectors.md`

## 위젯
- `BetheBloch` · `TrackCurvature` · `ParticleSignatures` (+ 퀴즈 모드)

## 대표 수치 (`src/data/`, 자릿수 수준)
- MIP 의 에너지 손실: ~2 MeV/(g/cm²) (물질 종류에 거의 무관)
- 쌍생성 문턱: 1.022 MeV
- 복사 길이 X₀: 납 ~0.5 cm, 실리콘 ~10 cm, 물 ~36 cm
- 운동량–곡률 관계: p [GeV/c] ≈ 0.3 · B [T] · R [m]
- LHC 충돌 빈도 ~40 MHz → 저장 가능 ~kHz

## 그래프 (모두 개략도 / 교재 공식으로 계산)
- Bethe–Bloch: 단순화된 공식으로 계산한 곡선 (1/β² 감소 → 최소 → 완만한 상승)
- 광자 상호작용 우세 영역: 에너지 vs 원자번호 평면의 세 영역 개형

## 참고 자료
작성 근거 (저자용, 개념 확인)
- PDG Review: "Passage of Particles Through Matter"
- H. Kolanoski & N. Wermes, *Particle Detectors: Fundamentals and Applications* (2020)

더 읽을거리 (독자용, 학부 수준 — 최종 선정 필요)
- W. R. Leo, *Techniques for Nuclear and Particle Physics Experiments*
- C. Grupen & B. Shwartz, *Particle Detectors*
- CERN 의 대중용 검출기 소개 페이지

## 연계 (PLAN §2.5)
- **삽입하는 Primer**: `silicon-sensor` · `standard-model` (`measurement`)
- **이 페이지가 원본인 Primer**: `ionization`, `cherenkov` (`interactions`), `scintillation`, `tpc`, `magnetic-tracking`, `particle-id` (`measurement`)
- **Bridge (나가는 연결)** — "이 기술이 실제로 쓰이는 곳"
  - `interactions` (중성미자) → Neutrinos `#ghost`
  - `measurement` (반도체) → Semiconductor `#mechanism`
  - `measurement` (체렌코프 · 섬광 사용처) → Neutrinos `#detection`
  - `measurement` (TPC 사용처) → Dark Matter `#direct-detection`, Heavy-Ion `#detection`
- **공유 장면 · 위젯**: `BetheBloch` (Heavy-Ion 과 공유), `shared.magnetic-track`, `shared.tpc` — 시안 테마
- **Related Topics**: Semiconductor Detectors, Neutrinos, Heavy-Ion
- **앞/뒤 페이지 링크**: `observation` (hook 의 문단), `signal-to-data` (measurement 신호 변환 뒤, design 의 트리거 스텝, 페이지 끝)
