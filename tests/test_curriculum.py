import re

from ai_rag.curriculum import all_key_papers, load_curriculum

ARXIV_RE = re.compile(r"^\d{4}\.\d{4,5}$")


def _notions():
    return [n for d in load_curriculum() for n in d.notions]


def test_fifteen_domains_with_required_ids() -> None:
    domains = load_curriculum()
    assert len(domains) == 15
    ids = {d.id for d in domains}
    assert {"agents", "self-supervised"} <= ids
    assert all(5 <= len(d.notions) <= 10 for d in domains)


def test_notion_ids_are_unique() -> None:
    ids = [n.id for n in _notions()]
    assert len(ids) == len(set(ids))


def test_prerequisites_exist_and_are_acyclic() -> None:
    notions = {n.id: n for n in _notions()}
    for n in notions.values():
        for p in n.prerequisites:
            assert p in notions, f"{n.id} -> prérequis inconnu {p}"
    # tri topologique
    indeg = {i: 0 for i in notions}
    for n in notions.values():
        for _ in n.prerequisites:
            indeg[n.id] += 1
    ready = [i for i, d in indeg.items() if d == 0]
    seen = 0
    children: dict[str, list[str]] = {i: [] for i in notions}
    for n in notions.values():
        for p in n.prerequisites:
            children[p].append(n.id)
    while ready:
        cur = ready.pop()
        seen += 1
        for c in children[cur]:
            indeg[c] -= 1
            if indeg[c] == 0:
                ready.append(c)
    assert seen == len(notions), "cycle dans les prérequis"


def test_key_papers_are_well_formed() -> None:
    for n in _notions():
        assert n.key_papers, f"{n.id} sans papier clé"
        for pid in n.key_papers:
            assert ARXIV_RE.match(pid), f"{n.id}: id arXiv invalide {pid}"


def test_all_key_papers_maps_to_domains() -> None:
    mapping = all_key_papers()
    assert "self-supervised" in mapping["2002.05709"]  # SimCLR
    assert all(isinstance(v, list) and v for v in mapping.values())
