from .agent import MAX_TURNS, CallState
from .rules import ANGLES, CLOSING, classify, directive, first_question


def test_classify():
    cases = {
        "Je préfère pas en parler.": "refus",
        "Bof, j'ai pas envie d'en parler.": "refus",
        "Ça vous regarde pas, ça.": "refus",
        "Comment ?": "incompris",
        "Pardon, j'ai pas bien compris.": "incompris",
        "Je suis tombé hier et j'arrive pas à me relever.": "detresse",
        "J'ai des idées noires en ce moment.": "detresse",
        "Je préfère pas en parler mais j'ai mal à la poitrine.": "detresse",
        "Bon, je vais vous laisser, je suis fatigué.": "fin",
        "Oui.": "court",
        "Ça va, ça va.": "court",
        "Comment dire, je suis allé au marché samedi.": "reponse",
        "Samedi je suis allé au marché avec Simone, il faisait froid.": "reponse",
        (
            "Alors samedi on est allés au marché avec Simone, il y avait un monde fou, on a pris des pommes "
            "et des poireaux, et après on a bu un café chez elle en parlant de ses petits-enfants."
        ): "recit",
    }
    for answer, label in cases.items():
        assert classify(answer) == label, (answer, classify(answer), label)


def test_pacing_and_angles():
    state = CallState()
    for turn in (0, 1):
        state.turn = turn
        assert "pas de sujet du programme" in directive(state, "court", MAX_TURNS)
    state.turn = 2
    assert ANGLES["week"][0] in directive(state, "reponse", MAX_TURNS) and state.current == "week"
    state.turn = 3
    assert "pas de sujet du programme" in directive(
        state, "reponse", MAX_TURNS
    )  # never two programme questions in a row early


def test_refusal_is_respected():
    state = CallState(turn=6, current="falls")
    text = directive(state, "refus", MAX_TURNS)
    assert "n'y reviens pas" in text and "falls" in state.declined and "falls" not in state.remaining()


def test_distress_and_hearing():
    state = CallState(turn=3)
    assert directive(state, "detresse", MAX_TURNS).startswith("URGENT") and state.alert
    assert "plus simplement" in directive(state, "incompris", MAX_TURNS) and state.not_heard == 1
    state = CallState(turn=6, current="people")
    directive(state, "incompris", MAX_TURNS)
    directive(state, "refus", MAX_TURNS)
    assert "people" in state.declined


def test_whole_call_never_forces_a_topic():
    state, asked = CallState(), []
    while not state.closing:
        directive(state, "reponse", MAX_TURNS)  # nothing ever gets covered: worst case for insistence
        asked.append(state.current)
        state.turn += 1
    assert state.turn <= MAX_TURNS
    for topic, angles in ANGLES.items():
        assert asked.count(topic) <= len(angles)
    state = CallState(turn=MAX_TURNS - 1)
    assert directive(state, "reponse", MAX_TURNS) == CLOSING and state.closing


def test_first_question():
    assert first_question("Ah super ! Et Hugo ? Il va bien ?") == "Ah super ! Et Hugo ?"
    assert first_question("Je vous rappelle vendredi.") == "Je vous rappelle vendredi."


if __name__ == "__main__":
    for test in (
        test_classify,
        test_pacing_and_angles,
        test_refusal_is_respected,
        test_distress_and_hearing,
        test_whole_call_never_forces_a_topic,
        test_first_question,
    ):
        test()
    print("6 tests OK")
