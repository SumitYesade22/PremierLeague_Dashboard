from dataclasses import dataclass, field
from src.updater.data.fantasy import FantasyData
from src.updater.data.teams import TeamsData


@dataclass
class Data:
    teams: TeamsData = field(default_factory=TeamsData)
    fantasy: FantasyData = field(default_factory=FantasyData)
