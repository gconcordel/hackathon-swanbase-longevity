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
    assert all(d["label"] in text for d in DOMAINS["fr"].values()) and "angle le plus indirect" in text
    assert DOMAINS["fr"]["falls"]["angles"][0] in text and "seulement ensuite" in text


def test_refusal_is_respected():
    state = call_at(6, "Et pour les escaliers, vous vous sentez stable ?")
    text = directive(state, "refus", MAX_TURNS)
    assert "n'y reviens pas" in text and "falls" in state.declined and "falls" not in state.remaining()
    state.turn = 3
    assert DOMAINS["fr"]["falls"]["angles"][0] not in directive(state, "reponse", MAX_TURNS)


def test_distress_hearing_closing():
    state = call_at(3)
    assert directive(state, "detresse", MAX_TURNS).startswith("URGENT") and state.alert
    assert "plus simplement" in directive(state, "incompris", MAX_TURNS) and state.not_heard == 1
    state = call_at(MAX_TURNS - 1)
    assert directive(state, "reponse", MAX_TURNS) == CLOSING["fr"] and state.closing
    state = call_at(4)
    state.covered = set(DOMAINS["fr"])
    assert directive(state, "reponse", MAX_TURNS) == CLOSING["fr"]


def test_person_sheet_reaches_mistral_and_metrics():
    assert PERSON["fr"]["prenom"] in TURN_PROMPT["fr"] and "Cadre scientifique" in TURN_PROMPT["fr"] and "Sophie" in profile_text(PERSON["fr"])
    state = CallState(pauses_ms=[1600, 1600], revealed={"pauses", "people"}, people={"fille"})
    m = metrics(state)
    assert (
        m["pauses"]["status"] == "signal" and m["people"]["status"] == "watch"
    )  # 1,6 s against a 0,8 s reference; 1 close against 4


def test_first_question():
    assert first_question("Ah super ! Et Hugo ? Il va bien ?") == "Ah super ! Et Hugo ?"
    assert first_question("Je vous rappelle vendredi.") == "Je vous rappelle vendredi."


def test_english_rules():
    cases = {
        "I'd rather not talk about it.": "refus",
        "That's none of your business.": "refus",
        "Sorry?": "incompris",
        "I didn't catch that, can you repeat?": "incompris",
        "I fell yesterday and I can't get up.": "detresse",
        "I've been having dark thoughts lately.": "detresse",
        "I'd rather not talk about it but I have a pain in my chest.": "detresse",
        "Could you help me remember the score?": "reponse",
        "Well, I'll let you go, I'm tired.": "fin",
        "Yes.": "court",
        "On Saturday I went to the market with Simone, it was cold.": "reponse",
    }
    for answer, label in cases.items():
        assert classify(answer, "en") == label, (answer, classify(answer, "en"), label)
    assert topic_of("And do you feel steady on your feet, on the stairs?", "en") == "falls"
    assert topic_of("Did you have any visitors or phone calls?", "en") == "people"
    assert topic_of("Oh, I'm glad! And your tulips, are they holding up?", "en") is None


def test_english_call():
    state = CallState(lang="en", turn=3, history=[{"role": "assistant", "content": "Hello"}])
    text = directive(state, "reponse", MAX_TURNS)
    assert DOMAINS["en"]["falls"]["angles"][0] in text and "most indirect angle" in text
    assert directive(state, "detresse", MAX_TURNS).startswith("URGENT")
    assert "Scientific frame" in TURN_PROMPT["en"] and "his daughter" in TURN_PROMPT["en"]
    state = CallState(lang="en", pauses_ms=[1600, 1600], revealed={"pauses", "falls"}, falls=True)
    m = metrics(state)
    assert m["pauses"]["display"] == "1.6 s" and m["falls"]["display"] == "Yes"


if __name__ == "__main__":
    for test in (
        test_classify,
        test_topic_of,
        test_soft_frame,
        test_refusal_is_respected,
        test_distress_hearing_closing,
        test_person_sheet_reaches_mistral_and_metrics,
        test_first_question,
        test_english_rules,
        test_english_call,
    ):
        test()
    print("9 tests OK")
