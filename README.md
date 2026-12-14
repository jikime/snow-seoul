# 눈 내리는 서울

12월 15일 오후 5시 40분, 성북동을 떠올리며 구성한 가상의 주택가입니다. 낮은 담장과 슈퍼를 지나 눈길을 따라 걸어 보세요. 모퉁이를 돌기 전에 뒤를 돌아보면 방금 지나온 자리에 발자국이 남습니다.

![성북동 골목 입구에서 바라본 함박눈](docs/screenshots/00-interface.jpg)

## 가장 빠르게 시작하기

1. ZIP 파일을 한 폴더에 풉니다.
2. **SnowTown.html**을 Chrome처럼 WebGL 2를 지원하는 브라우저에서 엽니다. 인터넷 연결과 설치 과정 없이 실행됩니다.
3. 화면을 클릭하거나 W 키를 눌러 산책을 시작하세요. 브라우저의 자동 재생 제한 때문에 첫 동작 뒤에 소리가 켜집니다. 오른쪽 아래 스피커 버튼으로 소리만 켜고 끌 수도 있습니다.

단일 HTML에는 JPEG 텍스처와 WAV 음원을 포함했습니다. 표준 빌드는 KTX2 압축 텍스처를 먼저 사용하고, 읽을 수 없으면 JPEG로 전환합니다. 고해상도 화면에서 속도가 느리면 오른쪽 위 조절 버튼을 눌러 그래픽 품질을 낮춰 주세요.

## 소스에서 실행하기

Node.js 22.23.1과 npm 12.0.2에서 확인했습니다. 프로젝트 폴더를 터미널로 열고 실행합니다.

```sh
npm ci
npm run dev
```

터미널에 표시된 주소를 엽니다. 기본 포트는 5173이며 다른 앱에서 사용 중이면 다음 포트로 바뀔 수 있습니다.

| 명령 | 용도 |
|---|---|
| `npm run build` | 상대 경로를 사용하는 정적 사이트를 dist 폴더에 생성 |
| `npm run preview` | 방금 만든 dist 폴더를 로컬 HTTP로 확인 |
| `npm run offline` | 표준 빌드와 단일 파일 SnowTown.html을 함께 생성 |
| `npm run check` | 빌드한 사이트를 Chrome에서 열어 입력·그래픽·성능 검사와 화면 캡처 수행 |
| `node tools/standalone-test.mjs` | 네트워크를 끈 브라우저에서 단일 파일 구동 확인 |
| `npm run models` | 실행 중인 개발 서버에서 정적 GLB 두 개를 내보낸 뒤 다시 읽어 검증 |

배포할 때는 dist 폴더의 내용 전체를 정적 웹 서버에 복사하세요. dist/index.html은 HTTP용이며, 파일을 직접 여는 경우에는 루트의 SnowTown.html을 사용하세요.

검증과 모델 추출 도구는 기본적으로 로컬 Chrome을 사용합니다. Chrome이 없다면 `npx playwright install chromium`을 실행한 뒤 환경 변수 `BROWSER=chromium`을 설정할 수 있습니다. 모델 추출 시 개발 서버 주소가 다르면 `URL=http://127.0.0.1:5174/ npm run models`와 같이 마지막 슬래시까지 넣어 주세요. `npm run check`는 기존 검증 이미지와 측정 JSON을 갱신합니다.

## 조작

| 입력 | 동작 |
|---|---|
| W A S D 또는 방향키 | 이동 |
| 마우스 드래그 | 화면을 끌어 둘러보기 |
| 화면 클릭 후 마우스 이동 | 마우스 포인터를 잠그고 자유롭게 둘러보기 |
| Shift와 이동 키 | 빠르게 걷기 |
| Space | 멈춰서 바라보는 감상 모드와 산책 모드 전환 |
| F | 안내 표시가 없는 PNG 사진 저장 |
| R | 입구로 복귀. 이전에 남긴 눈길 흔적은 유지 |
| H | 화면 안내 전체 표시 또는 숨김 |
| Esc | 마우스 잠금이나 감상 모드 해제, 설정 닫기 |

휴대폰은 왼쪽 아래 원을 밀어 걷고, 다른 손으로 화면을 끌어 시점을 돌립니다. 오른쪽 위 조절 버튼에서 **처음 위치**, **감상 모드**, **사진 저장**을 선택합니다. 감상 모드에서 화면을 두 번 누르면 돌아옵니다.

## 날씨와 화면 설정

오른쪽 위 눈송이 버튼을 누르면 [첫눈](docs/screenshots/preset-0.jpg), [함박눈](docs/screenshots/preset-1.jpg), [폭설](docs/screenshots/preset-2.jpg), [새벽 골목](docs/screenshots/preset-3.jpg), [크리스마스 이브](docs/screenshots/preset-4.jpg), [한겨울 밤](docs/screenshots/preset-5.jpg), [눈 내린 아침](docs/screenshots/preset-6.jpg)이 나옵니다.

- **날씨**에서 강설량과 눈송이 크기, 풍속과 방향, 적설량, 안개 밀도를 바꿉니다.
- **빛과 색**에서 시각, 주변 밝기, 가로등 밝기, 색온도를 조정합니다. 색온도는 화면의 화이트 밸런스를 따뜻하거나 차갑게 바꾸는 근삿값입니다.
- **카메라 · 소리**에서 시야각 70~85도, 흔들림, 환경음 크기를 조절합니다. 멀미에 민감하다면 흔들림을 0으로 설정하세요.
- 네 단계 그래픽 품질과 FPS 표시는 탭 아래에 있습니다. [데스크톱 설정](docs/screenshots/13-settings.jpg)과 [모바일 설정](docs/screenshots/15-mobile-settings.jpg)을 참고하세요.

## 프로젝트 구성

| 위치 | 내용 |
|---|---|
| src/main.js, world.js | 실행 순서, 좌표, 날씨와 시간 변화 |
| src/houses.js, street.js | 주택·상점 24동, 전선, 식생, 생활 소품과 차량을 만드는 절차적 모델 |
| src/ground.js, weather.js | 노면의 높이와 재질, 발자국·바퀴 자국, GPU 눈발, 수증기 |
| src/lighting.js, pipeline.js, shaders/ | 조명, HDR 렌더 타깃, 간접광, 눈부심, 반사, 노출, 렌즈 효과 |
| src/player.js, ui.js, style.css, sound.js | 보행과 충돌, 화면 조작, 공간 음향 |
| public/houses/ | KTX2 8장, JPEG 대체 표면과 실내·간판 아틀라스, Basis 트랜스코더 |
| public/audio/ | 직접 합성한 단일 채널 22.05kHz WAV 음원 19개 |
| models/homes.glb, models/street.glb | 모델링 도구에서 열어볼 수 있는 건축물과 거리 정적 모델 |
| docs/ | 실제 Chrome 캡처, 시각 개선 기록, 측정 결과 |

두 GLB를 같은 장면의 원점에 배치하면 위치가 맞습니다. 앱은 같은 형상을 코드에서 생성하므로 GLB를 다운로드하거나 다시 읽지 않습니다. GLB에는 런타임 노면 셰이더, 눈발, 광원 변화와 보행 로직이 포함되지 않습니다. 이 효과는 브라우저에서 확인하세요.

`python3 tools/sounds.py`로 음원을 다시 만들 수 있습니다. 건축 표면 생성기 `tools/house_surfaces.py`에는 NumPy, Pillow, basisu와 macOS의 Apple SD 산돌고딕 Neo 글꼴 경로가 필요합니다. 결과물을 동봉했으므로 실행과 빌드에는 Python이나 글꼴 설치가 필요 없습니다.

[구현 범위와 렌더링 구조](CONTRACT.md) · [비교 화면과 검증 결과](docs/REPORT.md) · [측정 원본](docs/measurements.json)

Three.js의 MIT 라이선스는 public/THREE-LICENSE.txt에, Basis Universal의 Apache 2.0 라이선스는 public/houses/basis/LICENSE에 있습니다. 외부 참고 사진은 골목의 구도와 빛을 비교하는 데 사용했고 결과물에 재배포하지 않았습니다.
# snow-seoul
