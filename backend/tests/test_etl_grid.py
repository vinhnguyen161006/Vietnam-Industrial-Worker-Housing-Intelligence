import numpy as np
import pytest
from shapely.geometry import box
from shapely.ops import unary_union

from app.etl.grid import CELL_METRES, build_cells, split_pixels

AREA = box(106.80, 10.93, 106.83, 10.96)


def cells():
    lng, lat = np.meshgrid(np.linspace(106.8005, 106.8295, 60), np.linspace(10.9305, 10.9595, 60))
    points = np.column_stack([lng.ravel(), lat.ravel()])
    return build_cells(AREA, points, np.full(len(points), 2.0), 12345)


def test_cell_population_adds_up_to_the_official_figure():
    assert cells()["population"].sum() == pytest.approx(12345, abs=1)


def test_cells_tile_the_area_without_overlap():
    metric = cells().to_crs(32648)
    assert metric.area.max() <= CELL_METRES**2 * 1.005
    assert metric.area.sum() == pytest.approx(unary_union(list(metric.geometry)).area, rel=1e-3)
    assert unary_union(list(cells().geometry)).area == pytest.approx(AREA.area, rel=1e-3)


def test_an_area_without_residential_pixels_is_an_error():
    with pytest.raises(ValueError):
        build_cells(AREA, np.empty((0, 2)), np.empty(0), 100)


def test_pixels_are_split_into_equal_parts():
    points, weights = split_pixels(np.array([[107.0, 11.0]]), np.array([50.0]), 0.001, 0.001)
    assert len(points) == 25
    assert weights.sum() == pytest.approx(50)
    assert points.mean(axis=0) == pytest.approx([107.0, 11.0])
