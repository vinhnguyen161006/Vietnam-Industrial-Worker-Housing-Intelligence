import pandas as pd

from app.etl.import_data import keep_province


def test_keep_province_returns_only_the_focus_rows():
    frame = pd.DataFrame({"province_code": ["24", "75", "75", "31"], "name": ["a", "b", "c", "d"]})
    kept = keep_province(frame, "75")
    assert kept["name"].tolist() == ["b", "c"]


def test_keep_province_passes_an_empty_frame_through():
    empty = pd.DataFrame(columns=["province_code"])
    assert keep_province(empty, "75").empty
