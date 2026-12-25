from app.db.session import Base, engine


async def create_tables():
    """Create all tables. In production use Alembic migrations instead."""
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
