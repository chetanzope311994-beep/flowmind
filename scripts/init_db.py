#!/usr/bin/env python3
"""
Quick setup script — creates all tables and an optional admin user.
Usage: python scripts/init_db.py
       python scripts/init_db.py --admin-email admin@example.com --admin-password secret
"""

import argparse
import asyncio
import sys
import os

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))


async def main(admin_email: str | None, admin_password: str | None):
    from app.db.session import engine, Base
    from app.db import models  # noqa: F401

    print("Creating tables…")
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    print("✓ Tables created")

    if admin_email and admin_password:
        from app.db.session import AsyncSessionLocal
        from app.db.models import User
        from app.core.security import hash_password
        from sqlalchemy import select

        async with AsyncSessionLocal() as db:
            existing = await db.execute(select(User).where(User.email == admin_email))
            if existing.scalar_one_or_none():
                print(f"Admin {admin_email} already exists, skipping")
            else:
                admin = User(
                    email=admin_email,
                    full_name="Admin",
                    hashed_pw=hash_password(admin_password),
                    is_admin=True,
                    plan="enterprise",
                )
                db.add(admin)
                await db.commit()
                print(f"✓ Admin user created: {admin_email}")

    await engine.dispose()
    print("Done.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--admin-email", default=None)
    parser.add_argument("--admin-password", default=None)
    args = parser.parse_args()
    asyncio.run(main(args.admin_email, args.admin_password))
