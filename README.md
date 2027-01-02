# VINYL X

바이널엑스 공식 웹사이트 저장소입니다. 서비스, 포트폴리오, 상담 및 인사이트 콘텐츠를 정적 HTML로 제공합니다.

## 개발

별도 빌드 과정이 없는 정적 HTML/CSS/JavaScript 구조입니다.

```bash
python3 -m http.server 4173
```

브라우저에서 `http://localhost:4173`으로 접속합니다.

## 빌드와 배포

- 인사이트 데이터는 기존 `scripts/build-insights.mjs` 스크립트로 생성합니다.
- `main` 브랜치의 변경은 GitHub Pages 배포 워크플로로 배포됩니다.

```bash
node scripts/build-insights.mjs
```

## 기여

1. 작업용 브랜치를 생성합니다.
2. 변경 목적이 드러나도록 작은 단위로 커밋합니다.
3. Pull Request에 변경 내용과 확인 결과를 작성합니다.
4. 리뷰와 검증을 통과한 뒤 `main`에 병합합니다.
