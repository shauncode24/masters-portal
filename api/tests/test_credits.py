"""German credit matching: conversion, splitting, areas, points, outcome and the endpoints."""

from decimal import Decimal as D

from app.pipeline import topics, units
from app.schemas_credits import AreaRule, CreditRules, CreditSettings, PointsRule
from app.services import curricular as c

from test_planner import add_programme, ok

# Pure rules -------------------------------------------------------------------------------


def course(label="C", credits=4, topics_=(), kind="theory", status="completed", **extra):
    return c.Course(label, label, D(credits), kind, status,
                    topics=[(t, D(s)) for t, s in topics_], **extra)


def area(name, minimum, *keys, **extra):
    return AreaRule(name=name, min_ects=D(minimum), topics=list(keys), **extra)


def run(rules, *pairs):
    return c.area_results(rules, c.allocate(rules, [(x, D(e)) for x, e in pairs]))


def convert(x, s, method="proportional", target=240):
    return c.ects_of(x, [x], s, method, target, D(30))


def test_the_three_ways_of_converting_credits():
    s = CreditSettings(total_credits=D(160), total_courses=48)
    x = course(weekly_hours=D(4))
    assert convert(x, s) == D(6)
    assert convert(x, s, "contact_hours") == D(5)  # 4 * 15 * 2.5 / 30
    assert convert(x, s, "course_count") == D(5)
    assert convert(x, CreditSettings()) is None
    assert convert(course(status="failed"), s) == 0
    assert convert(course(ects_override=D("7.5")), s) == D("7.5")
    # Honours credits: dividing by everything earned never passes the target.
    many = [course(credits=90), course(credits=90)]
    earned = CreditSettings(total_credits=D(160), honours="earned")
    assert sum(c.ects_of(x, many, earned, "proportional", 240, D(30)) for x in many) == 240


def test_kind_and_status_are_worked_out_from_the_marksheet():
    assert c.kind_of("Engineering Chemistry Laboratory") == "lab"
    assert c.kind_of("Major Project Stage II") == "thesis"
    assert c.kind_of("Presentation and Communication Skills") == "non_academic"
    assert c.status_of("FF", None, None) == "failed"
    assert c.status_of(None, None, None) == "in_progress"
    assert c.status_of("Credit", None, None) == "completed"


def test_a_course_splits_by_topic_or_counts_whole():
    course_ = course("Discrete", topics_=[("discrete_mathematics", "0.5"), ("logic", "0.5")])
    rules = CreditRules(areas=[area("Maths", 18, "discrete_mathematics"), area("Theory", 12, "logic")])
    assert [a.completed for a in run(rules, (course_, 6))] == [3, 3]
    whole = rules.model_copy(update={"split_courses": False})
    assert [a.completed for a in run(whole, (course_, 6))] == [6, 0]
    # A small part of a course does not carry it into an area.
    passing = course(topics_=[("logic", "0.2")])
    assert [a.completed for a in run(whole, (passing, 6))] == [0, 0]


def test_surplus_moves_on_but_never_covers_another_area():
    rules = CreditRules(areas=[
        area("Practical", 6, "databases"),
        area("Theory", 6, "logic"),
        area("Further CS", 6, "databases", takes_surplus=True),
    ])
    db = course("DB", topics_=[("databases", "1")])
    got = run(rules, (db, 6), (course("DB2", topics_=[("databases", "1")]), 6))
    assert [a.completed for a in got] == [6, 0, 6]
    assert [a.missing for a in got] == [0, 6, 0]


def test_thesis_and_running_courses():
    rules = CreditRules(areas=[area("Practical", 6, "databases")])
    thesis = course(kind="thesis", topics_=[("databases", "1")])
    later = course(status="in_progress", topics_=[("databases", "1")])
    got = run(rules, (thesis, 12), (later, 6))
    assert got[0].completed == 0 and got[0].in_progress == 6
    assert c.decide(rules, got, 240, 0)[0] == "sufficient_if_passed"


def test_outcomes_follow_the_programmes_own_limits():
    base = [area("Maths", 18, "calculus", core=True)]
    short = run(CreditRules(areas=base), (course(topics_=[("calculus", "1")]), "17.5"))
    assert short[0].missing == D("0.5")

    def outcome(unreviewed=0, **extra):
        return c.decide(CreditRules(areas=base, **extra), short, 240, unreviewed)[0]

    assert outcome(conditional="allowed", conditional_max=D(15)) == "may_be_conditional"
    assert outcome(conditional="allowed", conditional_max=D("0.25")) == "short_beyond_limit"
    assert outcome(conditional="none") == "short"
    assert outcome(max_core_missing=D("0.5")) == "short_beyond_limit"
    assert outcome(unreviewed=2) == "cannot_tell"
    assert c.decide(CreditRules(), [], 240, 0)[0] == "no_rules"


def test_points_can_be_all_or_nothing_with_grade_points():
    points = PointsRule(grade_max=D(7), grade_better_than=D("2.3"), grade_step=D("0.2"),
                        part_step_counts=True, pass_at=D(51), fail_below=D(41),
                        other_max=D(51), final_pass_at=D(85))
    rules = CreditRules(areas=[area("A", 6, "logic", points=D(40)), area("B", 6, "databases", points=D(10))],
                        points=points)
    got = run(rules, (course(topics_=[("logic", "1")]), 6), (course(topics_=[("databases", "1")]), 3))
    result = c.points_result(rules, got, D("2.2"))
    assert (result.curriculum, result.grade, result.total) == (40, 1, 41)
    assert result.verdict == "second_stage" and "44" in result.message
    assert c.grade_points(points, D("2.1")) == 1 and c.grade_points(points, D("1.9")) == 2
    assert c.grade_points(points, D("1.0")) == 7
    part = rules.model_copy(update={"points": points.model_copy(update={"area_mode": "proportional"})})
    assert c.points_result(part, got, D("2.3")).curriculum == 45


def test_german_grade_can_be_cut_to_one_decimal():
    assert c.german_grade(D("7.9"), D(10), D(4), 2) == D("2.05")
    assert c.german_grade(D("7.9"), D(10), D(4), 1) == D("2.0")
    assert c.german_grade(None, D(10), D(4), 2) is None


SYLLABUS = """Course pre-requisites: none
Module Unit Contents No of CO
1 Complex Numbers and Hyperbolic Functions 12 CO1
1.1 Statement of the theorem
2 Rank of Matrix and System of Equations 08 CO2
2.1 Types of matrices
3 Partial Differentiation and Application 10 CO3
Total 30 --
1 B. S. Grewal Higher Engineering Mathematics 43
"""


def test_units_are_read_with_their_hours_and_split_a_course():
    assert [(u.number, u.hours) for u in units.read(SYLLABUS)] == [(1, 12), (2, 8), (3, 10)]
    shares, basis = topics.suggest("Applied Mathematics I", SYLLABUS)
    assert basis == "unit hours"
    assert dict(shares) == {"calculus": D("0.7333"), "linear_algebra": D("0.2666")}
    assert topics.suggest("Database Management Systems", "")[1] == "course name"


# Endpoints --------------------------------------------------------------------------------


def semester(client, account):
    ok(client.put("/api/profile/semesters/1", headers=account.headers, json={"courses": [
        {"code": "CS301", "name": "Database Management Systems", "grade": "A", "credits": "4"},
    ]}))


def test_rules_are_typed_per_programme_and_matched(client, alice, bob):
    programme = add_programme(client, alice, country="de")
    semester(client, alice)
    path = f"/api/programmes/{programme['id']}"
    assert ok(client.get(f"{path}/credit-match", headers=alice.headers))["outcome"] == "no_rules"

    rules = {"areas": [{"name": "Databases", "min_ects": "6", "topics": ["databases"]}]}
    before = ok(client.put(f"{path}/credit-rules", headers=alice.headers, json=rules))
    assert before["outcome"] == "cannot_tell" and len(before["unreviewed"]) == 1

    ok(client.put("/api/credits/settings", headers=alice.headers, json={"total_credits": "160"}))
    credits = ok(client.post("/api/credits/confirm-suggestions", headers=alice.headers))
    assert credits["courses"][0]["ects"] == "6.00"
    after = ok(client.get(f"{path}/credit-match", headers=alice.headers))
    assert after["outcome"] == "sufficient"

    cards = ok(client.get("/api/credit-summaries", headers=alice.headers))
    assert [(card["outcome"], card["areas_met"] == card["areas_total"]) for card in cards] == [("sufficient", True)]
    assert credits["formula"]["result"].endswith("ECTS") and credits["formula"]["bottom"].endswith("credits")

    # Nobody else reads or writes it.
    ok(client.patch("/api/me", headers=bob.headers, json={"country": "de"}))
    course_id = credits["courses"][0]["course_id"]
    assert client.get(f"{path}/credit-match", headers=bob.headers).status_code == 404
    assert client.put(f"{path}/credit-rules", headers=bob.headers, json=rules).status_code == 404
    assert client.patch(f"/api/credits/courses/{course_id}", headers=bob.headers,
                        json={"kind": "lab"}).status_code == 404

    assert ok(client.get("/api/credit-summaries", headers=bob.headers)) == []

    too_much = {"topics": [{"topic": "databases", "share": "0.7"}, {"topic": "logic", "share": "0.7"}]}
    assert client.patch(f"/api/credits/courses/{course_id}", headers=alice.headers,
                        json=too_much).status_code == 422


def test_credit_matching_is_german_only(client, alice):
    ok(client.patch("/api/me", headers=alice.headers, json={"country": "us"}))
    assert client.get("/api/credits", headers=alice.headers).status_code == 409


# Required modules, repeated content, depth and units ---------------------------------------


def module_rules(**extra):
    from app.schemas_credits import ModuleRule

    module = ModuleRule(name="Databases", ects=D(8), keywords=["sql", "normalization", "transaction*", "indexing"])
    return CreditRules(areas=[area("Core", 0, "databases", modules=[module])], **extra)


def module_run(rules, ects, text, **extra):
    x = course("DB", topics_=[("databases", "1")], **extra)
    x.text = text
    pairs = [(x, D(ects))]
    return c.area_results(rules, c.allocate(rules, pairs), pairs)[0]


def test_a_required_module_needs_its_topics_and_enough_depth():
    good = module_run(module_rules(), 6, "SQL and normalization of relations")
    assert good.modules[0].met and good.missing == 0 and good.modules[0].coverage == 50
    thin = module_run(module_rules(), 6, "SQL only")
    assert not thin.modules[0].met and thin.missing == 8 and "indexing" in thin.modules[0].absent
    partial = module_run(module_rules(module_partial=True), 6, "SQL only")
    assert partial.missing == 6
    # Every topic in a tiny course is still not the module.
    shallow = module_run(module_rules(), 2, "SQL normalization transactions indexing")
    assert shallow.modules[0].coverage == 100 and not shallow.modules[0].met
    intro = module_run(module_rules(count_introductory=False), 6, "SQL normalization", level="introductory")
    assert intro.completed == 0 and not intro.modules[0].met
    running = module_run(module_rules(), 6, "SQL normalization", status="in_progress")
    assert running.modules[0].if_passed and running.if_passed


def test_repeated_lines_are_found():
    from app.pipeline import overlap

    first = overlap.lines("1.1 Loops, arrays and functions\n1.2 Pointers and memory allocation")
    second = overlap.lines("2.1 Arrays, loops and functions\n2.2 Classes and inheritance in Java")
    assert overlap.repeated(second, first) == {0}
    assert c.level_of("Introduction to IT") == "introductory"


def test_the_grade_can_come_from_the_best_courses_only():
    best = course(grade_points=D(10))
    worse = course(grade_points=D(6))
    pairs = [(worse, D(6)), (best, D(6))]
    assert c.best_average(pairs, D(6)) == 10
    assert c.best_average(pairs, D(9)) == D(26) / 3
    assert c.best_average([], D(6)) is None


def test_confirmed_topics_can_decide_the_older_area_requirement():
    from app.services import eligibility

    fact = eligibility.AreaFact("Mathematics", confirmed=["MA101"], confirmed_credits=D(12))
    r = {"kind": "subject_area", "subject_area": "mathematics", "min_value": D(12)}
    facts = eligibility.Facts(areas={"mathematics": fact}, has_courses=True)
    assert eligibility._compare(r, facts)[0] == "met"
    assert eligibility._compare({**r, "min_value": D(18)}, facts)[0] == "not_met"
    fact.unconfirmed = 2
    assert eligibility._compare({**r, "min_value": D(18)}, facts)[0] == "verify"


def test_units_edited_by_hand_set_the_topic_shares(client, alice):
    ok(client.patch("/api/me", headers=alice.headers, json={"country": "de"}))
    semester(client, alice)
    course_id = ok(client.get("/api/credits", headers=alice.headers))["courses"][0]["course_id"]
    units_ = [{"title": "SQL", "hours": "30", "topics": ["databases"]},
              {"title": "Predicate logic", "hours": "15", "topics": ["logic"]}]
    got = ok(client.patch(f"/api/credits/courses/{course_id}", headers=alice.headers,
                          json={"units": units_, "level": "standard", "repeat_percent": "25"}))["courses"][0]
    assert {t["topic"]: t["share"] for t in got["topics"]} == {"databases": "0.6666", "logic": "0.3333"}
    assert got["repeats"]["percent"] == "25.00" and len(got["units"]) == 2


def test_the_degree_total_follows_from_the_degree(client, alice):
    ok(client.patch("/api/me", headers=alice.headers, json={"country": "de"}))
    read = lambda: ok(client.get("/api/credits", headers=alice.headers))  # noqa: E731
    assert read()["degree_ects"] == 240 and "assumed" in read()["degree_ects_from"]
    degree = {"start_year": 2023, "end_year": 2026}
    ok(client.put("/api/profile/education/bachelor", headers=alice.headers, json=degree))
    assert read()["degree_ects"] == 180
    ok(client.put("/api/profile/education/bachelor", headers=alice.headers, json={**degree, "total_semesters": 8}))
    assert read()["degree_ects"] == 240
    own = ok(client.put("/api/credits/settings", headers=alice.headers, json={"target_ects": 210}))
    assert own["degree_ects"] == 210
