from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import FastAPI, Query, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from jose import JWTError, jwt
from .config import settings
from .database import Base, engine
from .routers import admin_router, auth_router, complaints_router, notifications_router
from .websocket_manager import ws_manager


@asynccontextmanager
async def lifespan(_app: FastAPI):
    Path(settings.UPLOAD_DIR).mkdir(parents=True, exist_ok=True)
    Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(
    title="University Complaint Management System (UCMS)",
    description="Real-time REST & WebSocket API for student complaint registration, tracking, and administrative resolution.",
    version="1.0.0",
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url="/redoc",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.FRONTEND_ORIGIN],
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)

app.mount("/uploads", StaticFiles(directory=settings.UPLOAD_DIR), name="uploads")

app.include_router(auth_router.router)
app.include_router(complaints_router.router)
app.include_router(admin_router.router)
app.include_router(notifications_router.router)


@app.get("/api/health", tags=["System"])
def health_check():
    return {"status": "ok", "database": settings.DB_NAME}


@app.websocket("/ws/updates")
async def websocket_updates(websocket: WebSocket, token: str = Query(...)):
    try:
        payload = jwt.decode(token, settings.JWT_SECRET_KEY, algorithms=[settings.JWT_ALGORITHM])
        user_id = int(payload.get("sub", 0))
        role = payload.get("role", "student")
    except (JWTError, ValueError):
        await websocket.close(code=1008)
        return

    if role == "admin":
        await ws_manager.connect_admin(websocket)
    else:
        await ws_manager.connect_user(user_id, websocket)

    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        if role == "admin":
            ws_manager.disconnect_admin(websocket)
        else:
            ws_manager.disconnect_user(user_id, websocket)
