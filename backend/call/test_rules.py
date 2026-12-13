from .agent import MAX_TURNS, PERSON, TURN_PROMPT, CallState, metrics
from .context import DOMAINS, profile_text
from .rules import CLOSING, classify, directive, first_question, topic_of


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


def test_topic_of():
    assert topic_of("Et vous vous sentez bien stable sur vos jambes, pour les escaliers ?") == "falls"
    assert topic_of("Qu'est-ce qui vous a fait plaisir cette semaine ?") == "mood"
    assert topic_of("Vous avez eu de la visite ou des coups de fil ?") == "people"
    assert topic_of("Et le match de Hugo, comment ça s'est passé ?") == "recall"
    assert topic_of("Vous êtes sorti un peu ?") == "week"
    # A pleasantry before the question does not open a domain.
    assert topic_of("Ah, ça me fait plaisir ! Et vos tulipes, elles tiennent le coup ?") is None


def call_at(turn, question="Bonjour"):
    return CallState(turn=turn, history=[{"role": "assistant", "content": question}])


def test_soft_frame():
    assert "Ne lance pas encore un domaine" in directive(call_at(0), "court", MAX_TURNS)
    text = directive(call_at(3), "reponse", MAX_TURNS)
    assert all(d["label"] in text for d in DOMAINS.values()) and "angle le plus indirect" in text
    assert DOMAINS["falls"]["angles"][0] in text and "ensuite, " + DOMAINS["falls"]["angles"][1] in text


def test_refusal_is_respected():
    state = call_at(6, "Et pour les escaliers, vous vous sentez stable ?")
    text = directive(state, "refus", MAX_TURNS)
    assert "n'y reviens pas" in text and "falls" in state.declined and "falls" not in state.remaining()
    state.turn = 3
    assert DOMAINS["falls"]["angles"][0] not in directive(state, "reponse", MAX_TURNS)


def test_distress_hearing_closing():
    state = call_at(3)
    assert directive(state, "detresse", MAX_TURNS).startswith("URGENT") and state.alert
    assert "plus simplement" in directive(state, "incompris", MAX_TURNS) and state.not_heard == 1
    state = call_at(MAX_TURNS - 1)
    assert directive(state, "reponse", MAX_TURNS) == CLOSING and state.closing
    state = call_at(4)
    state.covered = set(DOMAINS)
    assert directive(state, "reponse", MAX_TURNS) == CLOSING


def test_person_sheet_reaches_mistral_and_metrics():
    assert PERSON["prenom"] in TURN_PROMPT and "Cadre scientifique" in TURN_PROMPT and "Sophie" in profile_text(PERSON)
    state = CallState(pauses_ms=[1600, 1600], revealed={"pauses", "people"}, people={"fille"})
    m = metrics(state)
    assert (
        m["pauses"]["status"] == "signal" and m["people"]["status"] == "watch"
    )  # 1,6 s against a 0,8 s reference; 1 close against 4


def test_first_question():
    assert first_question("Ah super ! Et Hugo ? Il va bien ?") == "Ah super ! Et Hugo ?"
    assert first_question("Je vous rappelle vendredi.") == "Je vous rappelle vendredi."


if __name__ == "__main__":
    for test in (
        test_classify,
        test_topic_of,
        test_soft_frame,
        test_refusal_is_respected,
        test_distress_hearing_closing,
        test_person_sheet_reaches_mistral_and_metrics,
        test_first_question,
    ):
        test()
    print("7 tests OK")
