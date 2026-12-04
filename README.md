# StumbleByte Full Backend independente

Backend de referência para um cliente próprio. Inclui HTTP JSON e WebSocket, mas não copia nem reproduz rotas privadas do APK original.

## Render

Build: `npm ci`  
Start: `npm start`  
Health: `GET /health`  
WebSocket: `wss://SEU-SERVICO.onrender.com/?room=world`  
Nick padrão: `gg./sgbesty` quando o cliente não envia nick.

## Rotas

- `GET /health`, `GET /v1/config`, `GET /v1/maps`
- `POST /v1/auth/anonymous`, `POST /v1/auth/refresh`, `POST /v1/auth/logout`
- `GET /v1/player/me`, `PUT /v1/player/me`, `GET /v1/player/:id`
- `GET /v1/rooms`, `POST /v1/rooms`, `POST /v1/rooms/join`, `POST /v1/rooms/leave`
- `POST /v1/matchmaking/queue`, `GET /v1/matchmaking/status`
- `POST /v1/matches/create`, `GET /v1/matches/:id`, `POST /v1/matches/:id/start`
- `GET /v1/matches/:id/rounds`, `POST /v1/matches/:id/result`
- `POST /v1/events`, `GET /v1/events`

As rotas protegidas usam `Authorization: Bearer TOKEN` retornado pelo login anônimo. O estado é mantido em memória e é perdido quando o Render reinicia; produção precisa de banco e Redis/pub/sub.
