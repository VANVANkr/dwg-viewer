# DWG 뷰어 (폰 버전)

폰에서 DWG · DXF 도면을 열어 보고, 재고, 치수를 넣는 웹앱(PWA)이에요.

- 도면 파일은 **폰 안에서만** 열고 처리해요. 어디에도 올리지 않아요.
- 크롬에서 열고 「앱 설치」(또는 홈 화면에 추가)하면 앱처럼 전체화면으로 써요. 인터넷이 없어도 돼요.
- 기능: 치수(선 탭) · 거리 · 각도 · 면적(안쪽 탭) · 선 · 회전 · 되돌리기, 수평·수직/비스듬한/반지름/지름/각도/연속 치수, 번호 풍선, 레이어, 그림 저장·공유, DXF 저장, 최근에 연 도면(미리보기)

## 쓰인 외부 프로그램
- **GNU LibreDWG 0.14** (`dwg2dxf.wasm`, DWG → DXF 변환) — GPL-3.0 라이선스
  - 원본 코드: https://github.com/LibreDWG/libredwg (커밋 33bfac1) · https://www.gnu.org/software/libredwg/
  - 라이선스 전문: https://www.gnu.org/licenses/gpl-3.0.html
- **browser_wasi_shim** (`shim/`) — MIT / Apache-2.0
