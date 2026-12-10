from collections import defaultdict
from fastapi import WebSocket


class ConnectionManager:
    """Tracks live WebSocket connections per user and admin channel."""

    def __init__(self) -> None:
        self.user_connections: dict[int, list[WebSocket]] = defaultdict(list)
        self.admin_connections: list[WebSocket] = []

    async def connect_user(self, user_id: int, websocket: WebSocket) -> None:
        await websocket.accept()
        self.user_connections[user_id].append(websocket)

    async def connect_admin(self, websocket: WebSocket) -> None:
        await websocket.accept()
        self.admin_connections.append(websocket)

    def disconnect_user(self, user_id: int, websocket: WebSocket) -> None:
        if websocket in self.user_connections[user_id]:
            self.user_connections[user_id].remove(websocket)

    def disconnect_admin(self, websocket: WebSocket) -> None:
        if websocket in self.admin_connections:
            self.admin_connections.remove(websocket)

    async def send_to_user(self, user_id: int, payload: dict) -> None:
        dead: list[WebSocket] = []
        for ws in self.user_connections.get(user_id, []):
            try:
                await ws.send_json(payload)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.disconnect_user(user_id, ws)

    async def broadcast_admins(self, payload: dict) -> None:
        dead: list[WebSocket] = []
        for ws in self.admin_connections:
            try:
                await ws.send_json(payload)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.disconnect_admin(ws)


ws_manager = ConnectionManager()
