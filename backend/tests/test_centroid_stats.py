"""Centroids must always carry core pricing stats — personas, budget
estimation, analytics and insights read them regardless of which feature
columns K-means happened to use."""
from agents.clustering_agent import ClusteringAgent


def test_centroid_always_carries_pricing_stats():
    members = [
        {"price": 10_000_000, "area": 200, "price_per_sqm": 50_000, "discount": 5, "location": "Cairo"},
        {"price": 14_000_000, "area": 280, "price_per_sqm": 50_000, "discount": 5, "location": "Cairo"},
        {"price": 12_000_000, "area": 240, "price_per_sqm": 50_000, "discount": 5, "location": "Cairo"},
    ]
    # clustering ran on non-pricing features only
    c = ClusteringAgent()._compute_centroid(members, features=["income_score"])
    assert c["avg_price"] == 12_000_000
    assert c["avg_area"] == 240
    assert c["avg_price_per_sqm"] == 50_000
    assert c["median_price_per_sqm"] == 50_000
