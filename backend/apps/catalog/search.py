"""Text matching for the customer's search. The app keeps the same rules in utils/searchText.js."""
import unicodedata

# People type Russian letters for the Tajik ones and "е" for "ё"
_LETTERS = str.maketrans("ёҳқғӣӯҷ", "ехкгиуч")


def normalise(text):
    text = unicodedata.normalize("NFC", text or "").casefold().translate(_LETTERS).replace("дж", "ч")
    return " ".join(text.split())


def matches(words, *texts):
    """Every word of the query occurs in one of the texts."""
    hay = " ".join(normalise(t) for t in texts if t)
    return all(w in hay for w in words)
