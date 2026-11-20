"""Merge upstream 0018 and Nimi voice-source 0012 branches."""
from collections.abc import Sequence

revision: str = "0019_merge_upstream_and_nimi"
down_revision: str | Sequence[str] | None = (
    "0018_pronunciation_profile_scope",
    "0012_nimi_voice_sources",
)
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
