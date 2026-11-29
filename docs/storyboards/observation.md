# Observation — 입자를 본다는 것 (What it means to observe a particle)

- 경로: `/{lang}/observation/`
- 장면 디렉터리: `src/scenes/observation/` (scene id 접두사 `obs.`)
- 성격: 도구(tool) 토픽. 검출기 페이지 **앞에** 오는 개념 페이지. 표시 순서 `TOPIC_ORDER` 에서 `detectors` 바로 앞.
- 액센트: 라임/연두 (`#b6e35a` dark, `#4f7a12` light) + 하늘색 보조 (`#9ad3ff` / `#1d5f99`)
- 핵심 메시지: **"관측은 상호작용이다. 그리고 우리가 붙잡는 입자는 대개 그 전에 일어난 일을 전하는 전령이다."**
- 출발점 (독자 피드백 2026-11-27, 검출기 D2·D3): "입자가 작아서 궤적을 본다" 로 시작하지 않는다.
  관측의 정의 — 무엇을 보고 싶은가에 따라 다르고, 상호작용으로 본다 — 에서 시작한다.
  입자를 검출하는 목적은 대개 입자 자체가 아니라 그 입자를 만든 상호작용이다.
- 읽기 시간 ~13 분, 6 층.

## 층별 구성
`hook` (T0) → `interaction` (T1) → `messenger` (T2) → `reconstruct` (T2) → `measure` (T3) → `beyond` (T4)

### 1. `hook` · T0 — 본다는 것은 부딪힌다는 것
- `obs.hook` (P1 scrub): 전등 → 빛이 지나감(아무것도 안 보임) → 공이 빛 속으로 → 산란된 광자 일부가 눈에 들어와 망막에 점 →
  공이 전자 하나로 줄고, 광자 하나가 부딪혀 검출기로, 전자는 되튐(Δp).
- 큰 숫자: 힉스 보손 수명 ~1.6 × 10⁻²² s — "어떤 장치에도 닿지 못한다. 아는 것은 모두 붕괴 산물에서."

### 2. `interaction` · T1 — 관측은 상호작용
- 정의: 입자가 측정계에 에너지·운동량을 넘기고, 그 변화가 기록될 때 관측.
- `obs.probe` (P2): 원자 하나 근접(전자가 받는 충격량) → 물질 블록 4 레인: 하전 입자(전자기, 자취) / 광자(한 점에서 쌍생성) /
  중성자(강력, 원자핵 되튐 양성자) / 중성미자(약력, 아무 일 없음).
- 본문: 어떤 상호작용에 기대느냐가 알 수 있는 것을 정한다. 질문이 탐침을 정한다 (양성자 모양 ↔ 전자 산란, 중성미자 ↔ 기다림, 힉스 ↔ 붕괴 산물).
- Deeper: 충격량 근사 Δp⊥ = 2ze²/(4πε₀bv) (Bohr → Bethe). Deeper: 드브로이 파장과 분해능 (λ ≈ 1.24 GeV fm / pc).

### 3. `messenger` · T2 — 입자는 전령
- `obs.lifetimes` (P8, Figure schematic): cτ 로그 눈금. Z/W/t/H, π⁰ … τ, D, B, K⁰_S, Λ … K±, π±, K⁰_L, μ, n, 안정 입자.
  상태: 전체 → 검출기에 닿는 최종 상태 입자 → 붕괴점이 보이는 것 / 붕괴 산물로만 보이는 것.
- `obs.event` (P2, 횡단면 이벤트 디스플레이): 사건 → **어디서** (꼭짓점, K⁰_S 의 V) → **무엇이** (Z→μμ, 불변 질량 91 GeV) →
  **무엇이 빠졌나** (W→eν, 잃어버린 횡운동량).
- Deeper: 왜 횡운동량만 균형을 이루는가, 가로 질량 m_T.

### 4. `reconstruct` · T2 — 일어난 일을 되짚기
- `obs.mass-peak` (P8, Figure simulated): 사건 하나의 질량 → 수천 사건 → Z 봉우리 (위치 = 질량, 폭 = 수명) → H→γγ 혹 (2012).
- Deeper: 불변 질량, M² = 2E₁E₂(1 − cos θ), Γ = ħ/τ.

### 5. `measure` · T3 — 무엇을 잴 것인가
- `obs.quantities` (P2): 1 GeV/c K⁺ 하나가 장치들을 지나감: 위치(실리콘) → 운동량(자기장, 새지타) → 관측의 교란(다중 산란) →
  시간(비행 시간) → 정체(β–p, m = p√(1/β² − 1)) → 에너지(열량계, 입자는 사라짐).
- Deeper: Highland 공식. Deeper: 하이젠베르크 현미경 (어림이라는 점 명시).
- 표: 질문별로 잘 재야 하는 양.

### 6. `beyond` · T4 — 도착하지 않는 것을 관측하기
- `obs.event` 재사용: **떨어진 꼭짓점** (장수명 입자 탐색, 2025 기준 미발견) → **보이지 않는 것** (모노제트 + 큰 잃어버린 횡운동량, 암흑물질 탐색).
- 본문: 쿼크는 가둠 때문에 제트로만 관측.
- Deeper: Mott (1929) — 구면파가 직선 궤적을 남기는 이유.
- 끝맺음: 검출기 페이지(각 입자를 어떻게 붙잡나), 신호→데이터 페이지(신호가 저장된 사건이 되기까지)로 연결 (본문 상대 링크; Bridge 는 wave 4 에서 connections.yaml 에 추가).

## 연계 (wave 4 에서 connections.yaml 로)
| from | to | 이유 |
|---|---|---|
| observation `#beyond` | detectors `#hook` (또는 첫 층) | 관측의 원리 → 입자별로 붙잡는 방법 |
| observation `#beyond` | signal-to-data `#hook` | 기록된 상호작용이 데이터가 되기까지 |
| observation `#messenger` | heavy-ion `#detection` | 붕괴 꼭짓점, 입자 식별 |
| observation `#beyond` | dark-matter `#search` | 충돌기에서의 암흑물질 탐색 (잃어버린 횡운동량) |
| observation `#interaction` | neutrinos `#ghost` | 약력만 느끼는 입자 |
| detectors 첫 층 | observation `#interaction` | 반대 방향 |
