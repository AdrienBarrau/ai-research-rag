# Frontend — Carnet IA

Next.js 16 (App Router), Tailwind CSS 4. Le mode Apprendre est généré statiquement à partir de
`../content` ; la recherche, le tuteur et la correction appellent l'API (`NEXT_PUBLIC_API_URL`).

```bash
npm install
cp .env.example .env.local   # NEXT_PUBLIC_API_URL=http://localhost:8000
npm run dev                  # http://localhost:3000
npm test                     # vitest
npm run build
```

Pour développer sans clés, lancer l'API factice depuis la racine : `make api-fake`.
Voir le [README principal](../README.md) et [docs/DEPLOY.md](../docs/DEPLOY.md).
