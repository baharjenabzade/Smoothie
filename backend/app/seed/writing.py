"""IELTS Academic Writing prompts: original content written for Smoothie, in the real test's format.

Task 1 prompts carry a `visual` the app draws as a chart or table: {kind, title, unit, labels, series}.
kind is line | bar | pie | table. For line and bar charts `labels` run along the x axis and every series
has one value per label; a pie chart has one series; a table's labels are its row names.
"""

TASK1_INSTRUCTION = "Summarise the information by selecting and reporting the main features, and make comparisons where relevant."

PROMPTS: list[dict] = [
    # ---------------------------------------------------------------- Task 1
    {
        "id": "t1-cycling-commute", "task": 1, "topic": "Transport",
        "prompt": "The line graph below shows the percentage of commuters who travelled to work by bicycle in three "
                  "European cities between 2000 and 2020.",
        "visual": {
            "kind": "line", "title": "Commuters cycling to work (%)", "unit": "%",
            "labels": ["2000", "2005", "2010", "2015", "2020"],
            "series": [
                {"name": "Northport", "values": [22, 25, 31, 38, 44]},
                {"name": "Westfield", "values": [15, 14, 16, 15, 17]},
                {"name": "Easton", "values": [5, 8, 12, 19, 28]},
            ],
        },
    },
    {
        "id": "t1-household-spending", "task": 1, "topic": "Economy",
        "prompt": "The bar chart below shows how average weekly household spending was divided between five "
                  "categories in one country in 1995 and 2020.",
        "visual": {
            "kind": "bar", "title": "Average weekly household spending (dollars)", "unit": "$",
            "labels": ["Housing", "Food", "Transport", "Leisure", "Technology"],
            "series": [
                {"name": "1995", "values": [120, 95, 60, 45, 10]},
                {"name": "2020", "values": [210, 105, 75, 70, 55]},
            ],
        },
    },
    {
        "id": "t1-energy-mix", "task": 1, "topic": "Environment",
        "prompt": "The pie chart below shows the sources of electricity generated in one country in 2022.",
        "visual": {
            "kind": "pie", "title": "Electricity generation by source, 2022 (%)", "unit": "%",
            "labels": ["Natural gas", "Coal", "Wind", "Solar", "Hydro", "Nuclear"],
            "series": [{"name": "2022", "values": [34, 18, 20, 9, 7, 12]}],
        },
    },
    {
        "id": "t1-museum-visitors", "task": 1, "topic": "Culture",
        "prompt": "The table below shows the number of visitors (in thousands) to four museums in one city in "
                  "2010, 2015 and 2020.",
        "visual": {
            "kind": "table", "title": "Museum visitors (thousands)", "unit": "",
            "labels": ["Science Museum", "Art Gallery", "History Museum", "Children's Museum"],
            "series": [
                {"name": "2010", "values": [410, 350, 280, 120]},
                {"name": "2015", "values": [460, 330, 300, 190]},
                {"name": "2020", "values": [210, 160, 150, 90]},
            ],
        },
    },
    {
        "id": "t1-water-use", "task": 1, "topic": "Environment",
        "prompt": "The bar chart below shows the amount of water used per person per day for different purposes "
                  "in two countries.",
        "visual": {
            "kind": "bar", "title": "Daily water use per person (litres)", "unit": "L",
            "labels": ["Drinking & cooking", "Washing", "Toilets", "Gardens", "Other"],
            "series": [
                {"name": "Country A", "values": [10, 55, 40, 35, 15]},
                {"name": "Country B", "values": [8, 30, 25, 5, 7]},
            ],
        },
    },
    # ---------------------------------------------------------------- Task 2
    {
        "id": "t2-remote-work", "task": 2, "topic": "Work",
        "prompt": "More and more people are working from home instead of travelling to an office. "
                  "Do the advantages of this development outweigh the disadvantages?",
    },
    {
        "id": "t2-university-free", "task": 2, "topic": "Education",
        "prompt": "Some people believe that university education should be free for all students, while others "
                  "think students should pay for it themselves. Discuss both views and give your own opinion.",
    },
    {
        "id": "t2-city-traffic", "task": 2, "topic": "Cities",
        "prompt": "Traffic congestion is becoming a serious problem in many cities. What are the causes of this "
                  "problem, and what measures could be taken to reduce it?",
    },
    {
        "id": "t2-children-technology", "task": 2, "topic": "Technology",
        "prompt": "Children today spend a lot of time using smartphones and tablets. Some people think this is "
                  "harmful, while others believe it helps them learn. Discuss both views and give your opinion.",
    },
    {
        "id": "t2-tourism-local", "task": 2, "topic": "Tourism",
        "prompt": "International tourism has brought many benefits to some countries, but it can also damage "
                  "local cultures and the environment. To what extent do you agree or disagree?",
    },
    {
        "id": "t2-old-buildings", "task": 2, "topic": "Society",
        "prompt": "Some people think that governments should spend money on preserving old buildings, while "
                  "others believe the money would be better spent on new housing and roads. Discuss both views "
                  "and give your own opinion.",
    },
    {
        "id": "t2-online-shopping", "task": 2, "topic": "Economy",
        "prompt": "Online shopping is replacing shopping in stores. Is this a positive or negative development?",
    },
]

BY_ID = {p["id"]: p for p in PROMPTS}
TASK2_INSTRUCTION = "Give reasons for your answer and include any relevant examples from your own knowledge or experience."


def describe_visual(v: dict | None) -> str:
    """The chart as plain text for the AI examiner, which cannot see the drawing."""
    if not v:
        return ""
    lines = [f"{v['kind']} - {v['title']}"]
    for s in v["series"]:
        pairs = ", ".join(f"{label}: {val}{v.get('unit', '')}" for label, val in zip(v["labels"], s["values"]))
        lines.append(f"{s['name']}: {pairs}")
    return "\n".join(lines)


def public(p: dict) -> dict:
    if p.get("paper"):  # a licensed Cambridge task: its chart image is served only to learners who may open it
        p = {k: v for k, v in p.items() if k not in ("image", "image_description")} | (
            {"image_url": f"/api/simulator/papers/{p['paper']}/assets/{p['image']}"} if p.get("image") else {})
    return {**p, "instruction": TASK1_INSTRUCTION if p["task"] == 1 else TASK2_INSTRUCTION,
            "min_words": 150 if p["task"] == 1 else 250, "minutes": 20 if p["task"] == 1 else 40}
