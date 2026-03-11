# Skordle

가로, 세로, 대각선으로 이어진 자모를 드래그해서 한글 단어를 만드는 보드 게임입니다. 개발 시 표준국어대사전 Open API로 현재 보드의 정답 목록을 미리 생성해 두고, 실제 앱은 그 정적 데이터를 읽어서 바로 시작합니다.

## 실행

1. 표준국어대사전 Open API 키를 발급받습니다.
2. 프로젝트 루트의 `.env.local`에 아래 값을 넣습니다.

```bash
STDICT_API_KEY=여기에_발급받은_키
```

3. 정답 목록을 생성합니다.

```bash
npm run generate:board
```

보드 모양은 `boards/current-board.txt`에서 수정합니다. 기본은 공백 없이 `ㄱㅏㅁ`처럼 쓰고, 공백이 들어간 위치는 실제 칸이 없는 빈 자리로 처리됩니다. 이 파일을 바꾼 뒤에는 정답 목록도 같이 갱신되도록 다시 `npm run generate:board`를 실행해야 합니다.

4. 개발 서버를 실행합니다.

```bash
npm run dev
```

브라우저에서 `http://localhost:3000`을 열면 게임을 확인할 수 있습니다.

## 동작 방식

- `scripts/generate-board-words.mjs`가 보드의 가능한 경로를 탐색합니다.
- 자모 경로를 한글 음절로 조합한 뒤, 표준국어대사전 API의 `exact` 검색으로 단어 여부를 확인합니다.
- 검증된 단어는 `src/lib/board-data.ts`에 정적 데이터로 저장됩니다.
- 앱은 이 파일을 직접 읽기 때문에 첫 진입 시 계산 대기가 없습니다.

## 참고

사용한 사전 API는 표준국어대사전 Open API 검색 엔드포인트입니다.

- 공식 문서: https://stdict.korean.go.kr/openapi/openApiInfo.do

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
