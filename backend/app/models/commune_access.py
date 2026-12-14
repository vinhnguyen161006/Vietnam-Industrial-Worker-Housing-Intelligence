from sqlalchemy import CheckConstraint, ForeignKey, Numeric, PrimaryKeyConstraint, String
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base


class CommuneAccess(Base):
    __tablename__ = "commune_access"
    __table_args__ = (
        PrimaryKeyConstraint("commune_code", "park_code", name="pk_commune_access"),
        CheckConstraint("metres >= 0", name="ck_commune_access_metres"),
    )

    commune_code: Mapped[str] = mapped_column(String(5), ForeignKey("communes.commune_code", ondelete="CASCADE"))
    park_code: Mapped[str] = mapped_column(String(32), ForeignKey("industrial_parks.park_code", ondelete="CASCADE"), index=True)
    metres: Mapped[float] = mapped_column(Numeric(12, 1))
