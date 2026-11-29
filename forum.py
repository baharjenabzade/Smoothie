from reportlab.lib.pagesizes import A4
from reportlab.lib import colors
from reportlab.pdfgen import canvas


SURVEY_TITLE = "IELTS Preparation Experience Survey"
SURVEY_INTRO = [
    "Help us understand the real challenges of preparing for IELTS. Thank you for taking the time to participate!",
    "This questionnaire aims to understand the experiences of IELTS candidates, particularly their challenges with "
    "speaking practice, vocabulary development, finding practice partners, receiving feedback, and using online "
    "preparation resources.",
    "Your responses will help us understand what students actually need and how we can make IELTS preparation "
    "more effective, accessible, and enjoyable.",
    "There are no right or wrong answers. Please share your honest experiences.",
    "Estimated completion time: 5-8 minutes  |  Privacy: Used for research and website development. No name required.",
]

# Type codes:
#   "radio"      -> single choice (exclusive radio group)
#   "checkbox"   -> multiple choice (independent checkboxes)
#   "long_text"  -> multi-line text field
#   "opt_text"   -> optional multi-line text field (e.g., Q19 follow-up, Q26)
SECTIONS = [
    (
        "Section 1: About Your IELTS Preparation",
        [
            (
                "1",
                "Have you taken the IELTS exam before? (Single choice)",
                "radio",
                [
                    "Yes, more than once",
                    "Yes, once",
                    "No, I'm currently preparing",
                    "I'm considering taking IELTS",
                ],
                False,
            ),
            (
                "2",
                "Which IELTS test are you preparing for? (Single choice)",
                "radio",
                [
                    "Academic",
                    "General Training",
                    "Not decided yet",
                ],
                False,
            ),
            (
                "3",
                "What is your target IELTS band score? (Single choice)",
                "radio",
                [
                    "5.0-5.5",
                    "6.0-6.5",
                    "7.0-7.5",
                    "8.0-8.5",
                    "9.0",
                    "Not sure yet",
                ],
                False,
            ),
            (
                "4",
                "How long have you been preparing for IELTS? (Single choice)",
                "radio",
                [
                    "Less than one month",
                    "1-3 months",
                    "3-6 months",
                    "6-12 months",
                    "More than one year",
                ],
                False,
            ),
            (
                "5",
                "How do you currently prepare for IELTS? (Select all that apply)",
                "checkbox",
                [
                    "Self-study",
                    "Private tutor",
                    "IELTS preparation classes",
                    "Online courses",
                    "Studying with friends or partners",
                    "AI-powered tools",
                ],
                True,
            ),
        ],
    ),
    (
        "Section 2: Your Speaking Practice Experience",
        [
            (
                "6",
                "How often do you practise IELTS Speaking? (Single choice)",
                "radio",
                [
                    "Every day",
                    "3-5 times a week",
                    "1-2 times a week",
                    "Occasionally",
                    "Almost never",
                ],
                False,
            ),
            (
                "7",
                "Which part of the IELTS Speaking test do you find the most challenging? (Single choice)",
                "radio",
                [
                    "Part 1 - Introduction and familiar topics",
                    "Part 2 - Individual long turn (cue card)",
                    "Part 3 - Discussion and abstract questions",
                    "All parts are equally challenging",
                    "None of them",
                ],
                False,
            ),
            (
                "8",
                "What are your biggest challenges when answering speaking questions? (Select up to 3)",
                "checkbox",
                [
                    "I struggle to generate ideas.",
                    "I cannot find the right vocabulary.",
                    "I repeat the same words and expressions.",
                    "I make grammatical mistakes.",
                    "I have difficulty speaking fluently.",
                    "I struggle to organize my answers.",
                    "I give answers that are too short.",
                    "I cannot develop my answers in enough detail.",
                    "I feel nervous or lack confidence.",
                    "I have difficulty understanding unfamiliar questions.",
                ],
                True,
            ),
            (
                "9",
                "What do you usually do when you don't know how to answer a speaking question? (Select all that apply)",
                "checkbox",
                [
                    "Search for sample answers online.",
                    "Look up vocabulary related to the topic.",
                    "Ask a teacher or friend.",
                    "Use AI tools such as ChatGPT.",
                    "Skip the question and move on.",
                    "Try to generate ideas independently.",
                ],
                True,
            ),
            (
                "10",
                "How difficult is it for you to find someone to practise speaking with? (Single choice)",
                "radio",
                [
                    "Very difficult",
                    "Somewhat difficult",
                    "Neither easy nor difficult",
                    "Relatively easy",
                    "Very easy",
                    "I prefer practising alone.",
                ],
                False,
            ),
            (
                "11",
                "If you have difficulty finding a speaking partner, what is the main reason? (Select all that apply)",
                "checkbox",
                [
                    "I don't know where to find speaking partners.",
                    "I cannot find someone at my English level.",
                    "Our schedules don't match.",
                    "I feel uncomfortable speaking with strangers.",
                    "I cannot find someone who is serious about practising.",
                    "I prefer practising with a native or advanced speaker.",
                    "I don't have this problem.",
                ],
                True,
            ),
            (
                "12",
                "How do you currently practise speaking? (Select all that apply)",
                "checkbox",
                [
                    "Speaking in front of a mirror.",
                    "Recording my voice.",
                    "Practising with friends or classmates.",
                    "Practising with a tutor.",
                    "Using AI speaking tools.",
                    "Answering random IELTS questions independently.",
                    "Participating in online speaking groups.",
                ],
                True,
            ),
        ],
    ),
    (
        "Section 3: Vocabulary and Idea Development",
        [
            (
                "13",
                "Which vocabulary-related difficulties do you experience? (Select all that apply)",
                "checkbox",
                [
                    "I cannot remember newly learned vocabulary.",
                    "I know words but cannot use them naturally.",
                    "I struggle to find appropriate words while speaking.",
                    "I use simple or repetitive vocabulary.",
                    "I struggle with collocations and natural expressions.",
                    "I don't know which vocabulary is useful for different IELTS topics.",
                    "I struggle to understand unfamiliar vocabulary.",
                    "I don't have significant vocabulary difficulties.",
                ],
                True,
            ),
            (
                "14",
                "How do you currently learn and remember new vocabulary? (Select all that apply)",
                "checkbox",
                [
                    "Vocabulary notebooks.",
                    "Flashcards or spaced-repetition apps.",
                    "Reading articles and books.",
                    "Watching videos and listening to podcasts.",
                    "Learning vocabulary through IELTS topics.",
                    "Using vocabulary lists from websites.",
                    "Learning words from sample answers.",
                ],
                True,
            ),
            (
                "15",
                "Would you find it useful to have related IELTS topics grouped together so you could practise "
                "different topics using shared vocabulary and ideas? (Single choice)",
                "radio",
                [
                    "Definitely",
                    "Probably",
                    "Not sure",
                    "Probably not",
                    "No",
                ],
                False,
            ),
        ],
    ),
    (
        "Section 4: Websites, Applications and Online Resources",
        [
            (
                "16",
                "Which websites or applications do you currently use for IELTS preparation? (Select all that apply)",
                "checkbox",
                [
                    "IELTS Liz",
                    "IELTS Simon",
                    "IELTS Advantage",
                    "British Council",
                    "IDP IELTS",
                    "E2 IELTS",
                    "IELTS Speaking platforms or question banks",
                    "ChatGPT or other AI tools",
                    "YouTube",
                ],
                True,
            ),
            (
                "17",
                "What do you like most about the websites or applications you use? (Long answer)",
                "long_text",
                [],
                False,
            ),
            (
                "18",
                "What problems or frustrations have you experienced when using these platforms? (Select all that apply)",
                "checkbox",
                [
                    "Too many advertisements or distractions.",
                    "Difficult or confusing navigation.",
                    "Outdated or repetitive questions.",
                    "Limited free features.",
                    "Lack of personalized feedback.",
                    "Feedback is inaccurate or too general.",
                    "Sample answers sound unnatural or memorized.",
                    "Difficult to track my progress.",
                    "Too much information without a clear learning path.",
                    "Not enough opportunities for speaking practice.",
                    "No suitable speaking partner feature.",
                    "Slow performance or technical problems.",
                    "I haven't experienced any significant problems.",
                ],
                True,
            ),
            (
                "19",
                "Have you ever stopped using a website or application because it didn't meet your expectations? "
                "(Single choice) — If yes, what made you stop using it? (Optional long answer)",
                "radio",
                [
                    "Yes",
                    "No",
                ],
                False,
            ),
            (
                "19b",
                "If yes, what made you stop using it? (Optional)",
                "opt_text",
                [],
                False,
            ),
        ],
    ),
    (
        "Section 5: Feedback and Improvement",
        [
            (
                "20",
                "How do you currently evaluate your speaking performance? (Select all that apply)",
                "checkbox",
                [
                    "My teacher evaluates my answers.",
                    "I practise with friends and receive their feedback.",
                    "I use AI-powered evaluation tools.",
                    "I compare my answers with sample answers.",
                    "I record myself and listen again.",
                    "I don't have a reliable way to evaluate my performance.",
                ],
                True,
            ),
            (
                "21",
                "What kind of feedback would help you improve your speaking the most? (Select up to 3)",
                "checkbox",
                [
                    "Grammar corrections with explanations.",
                    "Vocabulary suggestions and more natural alternatives.",
                    "Fluency and coherence evaluation.",
                    "Pronunciation feedback.",
                    "IELTS band score estimation.",
                    "Detailed feedback on answer structure.",
                    "Suggestions for developing ideas.",
                    "Examples of improved answers.",
                    "Personalized exercises based on my weaknesses.",
                ],
                True,
            ),
            (
                "22",
                "After receiving feedback on an answer, what do you usually do? (Single choice)",
                "radio",
                [
                    "Rewrite and practise the answer.",
                    "Learn the suggested vocabulary.",
                    "Record myself answering again.",
                    "Read the feedback but rarely practise again.",
                    "Move on to another question.",
                ],
                True,
            ),
        ],
    ),
    (
        "Section 6: Your Ideal IELTS Preparation Platform",
        [
            (
                "23",
                "If you could have one feature that would make IELTS preparation significantly easier, what would it be? "
                "(Long answer)",
                "long_text",
                [],
                False,
            ),
            (
                "24",
                "Which of the following features would you find most useful in an IELTS speaking platform? "
                "(Select up to 5)",
                "checkbox",
                [
                    "AI speaking partner for realistic conversations.",
                    "Speaking partner matching with other students.",
                    "Random IELTS speaking questions.",
                    "Questions categorized by IELTS topics.",
                    "Related topics grouped together.",
                    "Vocabulary recommendations for each topic.",
                    "Ideas and brainstorming assistance.",
                    "Grammar correction and detailed explanations.",
                    "Band score estimation and performance evaluation.",
                    "Personalized learning plans.",
                    "Progress tracking and performance history.",
                    "Sample answers at different band levels.",
                    "Vocabulary notebook and revision system.",
                    "Part 2 cue card practice with a timer.",
                    "Part 3 follow-up and discussion practice.",
                ],
                True,
            ),
            (
                "25",
                "What is the one thing you wish IELTS preparation websites understood better about students? "
                "(Long answer)",
                "long_text",
                [],
                False,
            ),
            (
                "26",
                "Is there anything else about your IELTS preparation experience that you would like to share? "
                "(Optional long answer)",
                "opt_text",
                [],
                False,
            ),
        ],
    ),
]


def wrap_text(c, text, font_name, font_size, max_width):
    c.setFont(font_name, font_size)
    words = text.split()
    lines = []
    current = ""
    for word in words:
        candidate = f"{current} {word}".strip()
        if c.stringWidth(candidate, font_name, font_size) <= max_width:
            current = candidate
        else:
            if current:
                lines.append(current)
            current = word
    if current:
        lines.append(current)
    return lines or [""]


def build_fillable_pdf(output_path="ielts_preparation_experience_survey_fillable.pdf"):
    width, height = A4
    margin_x = 42
    margin_top = 45
    margin_bottom = 45
    usable_w = width - 2 * margin_x

    c = canvas.Canvas(output_path, pagesize=A4)
    c.setTitle(SURVEY_TITLE)
    form = c.acroForm

    y = height - margin_top
    page_num = 1

    def draw_header_footer():
        c.saveState()
        c.setFont("Helvetica", 8)
        c.setFillColor(colors.grey)
        c.drawRightString(width - margin_x, margin_bottom - 20, f"Page {page_num}")
        c.drawString(margin_x, margin_bottom - 20, SURVEY_TITLE)
        c.restoreState()

    def new_page():
        nonlocal y, page_num
        draw_header_footer()
        c.showPage()
        page_num += 1
        y = height - margin_top

    def ensure_space(needed):
        nonlocal y
        if y - needed < margin_bottom:
            new_page()

    # Title banner
    ensure_space(60)
    c.setFillColor(colors.HexColor("#2E1F6E"))
    c.rect(margin_x, y - 34, usable_w, 34, stroke=0, fill=1)
    c.setFillColor(colors.white)
    c.setFont("Helvetica-Bold", 16)
    c.drawString(margin_x + 12, y - 22, SURVEY_TITLE)
    y -= 48

    # Intro lines
    for line in SURVEY_INTRO:
        wrapped = wrap_text(c, line, "Helvetica", 9.5, usable_w)
        ensure_space(len(wrapped) * 13 + 6)
        for wline in wrapped:
            c.setFillColor(colors.HexColor("#222222"))
            c.setFont("Helvetica", 9.5)
            c.drawString(margin_x, y - 10, wline)
            y -= 13
        y -= 4

    y -= 8

    for section_title, questions in SECTIONS:
        # Section heading
        ensure_space(34)
        y -= 8
        c.setFillColor(colors.HexColor("#EFE6FF"))
        c.rect(margin_x, y - 22, usable_w, 22, stroke=0, fill=1)
        c.setFillColor(colors.HexColor("#2E1F6E"))
        c.setFont("Helvetica-Bold", 11.5)
        c.drawString(margin_x + 8, y - 15, section_title)
        y -= 30

        for q_num, q_text, q_type, options, has_other in questions:
            prompt = f"{q_num}. {q_text}" if q_num != "19b" else q_text
            q_lines = wrap_text(c, prompt, "Helvetica-Bold", 10, usable_w)
            ensure_space(len(q_lines) * 14 + 22)

            for line in q_lines:
                c.setFillColor(colors.HexColor("#111111"))
                c.setFont("Helvetica-Bold", 10)
                c.drawString(margin_x, y - 10, line)
                y -= 13
            y -= 3

            if q_type == "radio":
                group_name = f"q_{q_num}_radio"
                for idx, opt in enumerate(options):
                    opt_lines = wrap_text(c, opt, "Helvetica", 9.5, usable_w - 26)
                    row_h = max(16, len(opt_lines) * 13 + 3)
                    ensure_space(row_h)

                    btn_size = 11
                    btn_x = margin_x + 8
                    btn_y = y - 12
                    form.radio(
                        name=group_name,
                        value=f"opt_{idx + 1}",
                        x=btn_x,
                        y=btn_y,
                        size=btn_size,
                        buttonStyle="circle",
                        borderColor=colors.HexColor("#4B33A3"),
                        fillColor=colors.white,
                        textColor=colors.HexColor("#4B33A3"),
                        selected=False,
                    )

                    text_y = y - 10
                    for oline in opt_lines:
                        c.setFillColor(colors.HexColor("#222222"))
                        c.setFont("Helvetica", 9.5)
                        c.drawString(margin_x + 25, text_y, oline)
                        text_y -= 13
                    y -= row_h

            elif q_type == "checkbox":
                for idx, opt in enumerate(options):
                    opt_lines = wrap_text(c, opt, "Helvetica", 9.5, usable_w - 26)
                    row_h = max(16, len(opt_lines) * 13 + 3)
                    ensure_space(row_h)

                    box_size = 11
                    box_x = margin_x + 8
                    box_y = y - 12
                    form.checkbox(
                        name=f"q_{q_num}_cb_{idx + 1}",
                        x=box_x,
                        y=box_y,
                        size=box_size,
                        buttonStyle="check",
                        borderColor=colors.HexColor("#4B33A3"),
                        fillColor=colors.white,
                        textColor=colors.HexColor("#4B33A3"),
                        checked=False,
                    )

                    text_y = y - 10
                    for oline in opt_lines:
                        c.setFillColor(colors.HexColor("#222222"))
                        c.setFont("Helvetica", 9.5)
                        c.drawString(margin_x + 25, text_y, oline)
                        text_y -= 13
                    y -= row_h

            elif q_type in ("long_text", "opt_text"):
                field_h = 54 if q_type == "long_text" else 42
                ensure_space(field_h + 8)
                form.textfield(
                    name=f"q_{q_num}_text",
                    x=margin_x + 8,
                    y=y - field_h,
                    width=usable_w - 8,
                    height=field_h,
                    borderColor=colors.HexColor("#888888"),
                    fillColor=colors.HexColor("#FAFAFC"),
                    textColor=colors.HexColor("#111111"),
                    fontName="Helvetica",
                    fontSize=9.5,
                    fieldFlags="multiline",
                )
                y -= field_h + 6

            if has_other:
                ensure_space(24)
                box_size = 11
                box_x = margin_x + 8
                box_y = y - 12
                form.checkbox(
                    name=f"q_{q_num}_other_cb",
                    x=box_x,
                    y=box_y,
                    size=box_size,
                    buttonStyle="check",
                    borderColor=colors.HexColor("#4B33A3"),
                    fillColor=colors.white,
                    textColor=colors.HexColor("#4B33A3"),
                    checked=False,
                )
                c.setFillColor(colors.HexColor("#222222"))
                c.setFont("Helvetica", 9.5)
                c.drawString(margin_x + 25, y - 10, "Other:")

                tf_x = margin_x + 58
                tf_w = usable_w - 58
                form.textfield(
                    name=f"q_{q_num}_other_text",
                    x=tf_x,
                    y=y - 15,
                    width=tf_w,
                    height=16,
                    borderColor=colors.HexColor("#999999"),
                    fillColor=colors.HexColor("#FAFAFC"),
                    textColor=colors.HexColor("#111111"),
                    fontName="Helvetica",
                    fontSize=9,
                )
                y -= 22

            y -= 8

    draw_header_footer()
    c.save()
    print(f"Saved fillable PDF to: {output_path}")


if __name__ == "__main__":
    build_fillable_pdf()