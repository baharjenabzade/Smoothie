"""IELTS Academic exam simulator tests: original content written for Smoothie in the real test's format
(40 questions, the same question types, instructions and timing). Not taken from any published test.

Structure: test -> parts -> groups -> questions. A group has one question `type`:
- tfng / ynng: statements answered TRUE/FALSE/NOT GIVEN or YES/NO/NOT GIVEN
- choice: one letter from `options`
- match: one option (letter or roman numeral) from the group's `options` list
- gap: inputs inside `lines`; a [[n]] marker is question n. `answers` lists the accepted spellings.
Every question has an `explain` shown after the test. The answer key never leaves the server before grading.
"""

TFNG_OPTS = ["TRUE", "FALSE", "NOT GIVEN"]
YNNG_OPTS = ["YES", "NO", "NOT GIVEN"]

READING_1 = {
    "slug": "academic-reading-1", "skill": "reading", "title": "Academic Reading — Test 1", "minutes": 60,
    "parts": [
        {
            "title": "Part 1",
            "instructions": "You should spend about 20 minutes on Questions 1–13, which are based on Reading Passage 1 below.",
            "passage": {
                "title": "The return of the urban beekeeper",
                "paragraphs": [
                    "Thirty years ago, keeping bees in a city would have struck most people as eccentric, if not "
                    "dangerous. Today, hives sit on the roofs of hotels, banks and schools in cities from London to "
                    "Tokyo. In Paris alone, the number of registered urban hives rose from around 300 in 2010 to more "
                    "than 2,000 a decade later, and similar growth has been recorded in many North American cities.",
                    "Part of the appeal is surprising: city bees often produce more honey than their rural cousins. "
                    "A colony in central Paris can yield up to 50 kilograms of honey a year, compared with roughly 15 "
                    "kilograms in the surrounding countryside. Beekeepers explain the difference by pointing to the "
                    "variety of flowering plants in parks, gardens and along streets, which bloom over a long season. "
                    "Farmland, by contrast, is often planted with a single crop and treated with pesticides that harm "
                    "insects.",
                    "Supporters of urban beekeeping also argue that it reconnects city dwellers with nature. Many "
                    "rooftop projects run workshops for local schoolchildren, who learn how a colony is organised and "
                    "taste honey made from flowers growing a few streets away. Some companies place hives on their "
                    "buildings as part of their environmental programmes, and a few employ a professional beekeeper "
                    "to look after them.",
                    "Not everyone is convinced, however. Ecologists have raised concerns that the rapid spread of "
                    "honeybee hives may harm wild bees. Unlike honeybees, which live in large managed colonies, most "
                    "of the world's 20,000 bee species live alone or in small groups, and many are already in decline. "
                    "Because honeybees are efficient foragers, a high density of hives can leave less pollen and "
                    "nectar for these wild species. A study in London found that the number of hives had grown faster "
                    "than the supply of flowers, raising the possibility that the city had more honeybees than it "
                    "could support.",
                    "Disease is a second worry. When hives are kept close together, infections such as the varroa "
                    "mite can spread quickly from one colony to the next, and there is some evidence that viruses "
                    "carried by honeybees can be passed to wild bees visiting the same flowers.",
                    "For these reasons, several cities now encourage residents to support pollinators in other ways. "
                    "Planting native flowers, leaving patches of grass uncut and installing 'bee hotels' — small "
                    "wooden boxes with hollow tubes where solitary bees can lay their eggs — are all promoted as "
                    "simpler and cheaper ways to help. Amsterdam, which has increased the area of wildflower verges "
                    "in the city by 40 per cent since 2015, reports that the number of wild bee species recorded "
                    "there has risen as a result.",
                    "Most experts agree that urban beekeeping is not harmful in itself. The problem, they say, is "
                    "balance: a city needs enough flowers for all of its bees, kept and wild. As one ecologist puts "
                    "it, 'If you want to save bees, plant flowers before you buy a hive.'",
                ],
            },
            "groups": [
                {
                    "type": "tfng", "range": [1, 6],
                    "instructions": "Do the following statements agree with the information given in Reading Passage 1? "
                                    "Write TRUE if the statement agrees with the information, FALSE if the statement "
                                    "contradicts the information, NOT GIVEN if there is no information on this.",
                    "questions": [
                        {"n": 1, "text": "The number of registered hives in Paris increased more than sixfold between 2010 and 2020.",
                         "answer": "TRUE", "explain": "Around 300 in 2010 rose to more than 2,000 a decade later — more than six times as many."},
                        {"n": 2, "text": "Honeybees in cities usually live longer than honeybees in the countryside.",
                         "answer": "NOT GIVEN", "explain": "The passage compares honey yields, not how long bees live."},
                        {"n": 3, "text": "Farmland tends to offer bees a wider variety of flowers than city parks do.",
                         "answer": "FALSE", "explain": "Farmland is 'often planted with a single crop', while cities have a variety of flowering plants."},
                        {"n": 4, "text": "Some businesses pay specialists to care for the hives on their buildings.",
                         "answer": "TRUE", "explain": "'a few employ a professional beekeeper to look after them'."},
                        {"n": 5, "text": "Most species of bee live in large colonies like honeybees.",
                         "answer": "FALSE", "explain": "'most of the world's 20,000 bee species live alone or in small groups'."},
                        {"n": 6, "text": "The London study recommended limiting the number of new hives.",
                         "answer": "NOT GIVEN", "explain": "The study found hives grew faster than flowers; no recommendation is mentioned."},
                    ],
                },
                {
                    "type": "gap", "range": [7, 13],
                    "instructions": "Complete the notes below. Choose ONE WORD AND/OR A NUMBER from the passage for each answer.",
                    "title": "Urban beekeeping",
                    "lines": [
                        "Benefits",
                        "• a city hive can produce up to [[7]] kilograms of honey each year",
                        "• cities have flowers that bloom over a long [[8]]",
                        "• rural bees may be harmed by [[9]] used on crops",
                        "• hives are used to teach [[10]] about how colonies work",
                        "Concerns",
                        "• wild bees may get less pollen and [[11]]",
                        "• diseases such as the varroa [[12]] can spread between hives",
                        "Alternatives",
                        "• 'bee hotels' are wooden boxes containing hollow [[13]]",
                    ],
                    "answers": {
                        "7": ["50", "fifty"], "8": ["season"], "9": ["pesticides", "pesticide"],
                        "10": ["schoolchildren", "children"], "11": ["nectar"], "12": ["mite"], "13": ["tubes"],
                    },
                    "explain": {
                        "7": "'can yield up to 50 kilograms of honey a year'.",
                        "8": "'which bloom over a long season'.",
                        "9": "'treated with pesticides that harm insects'.",
                        "10": "'workshops for local schoolchildren, who learn how a colony is organised'.",
                        "11": "'can leave less pollen and nectar for these wild species'.",
                        "12": "'infections such as the varroa mite'.",
                        "13": "'small wooden boxes with hollow tubes'.",
                    },
                },
            ],
        },
        {
            "title": "Part 2",
            "instructions": "You should spend about 20 minutes on Questions 14–26, which are based on Reading Passage 2 below.",
            "passage": {
                "title": "Why we sleep on it",
                "paragraphs": [
                    "A  For centuries, people have advised one another to 'sleep on' a difficult decision. Only in "
                    "the last few decades, however, have scientists begun to understand why this advice might be "
                    "sound. Research now suggests that sleep is not simply a period of rest for the brain, but an "
                    "active state in which memories are sorted, strengthened and connected.",
                    "B  Early evidence came from simple experiments. In one well-known study, volunteers learned a "
                    "list of word pairs in the evening. Half then slept for eight hours, while the other half stayed "
                    "awake through the night. When tested the next morning, the group that had slept remembered "
                    "around 20 per cent more pairs than the group that had not. Later studies found similar effects "
                    "for skills such as playing a short piece of music on a keyboard.",
                    "C  To explain these results, researchers turned to the different stages of sleep. During deep, "
                    "slow-wave sleep, recordings show bursts of activity in the hippocampus, a region involved in "
                    "forming new memories. These bursts appear to replay the day's experiences, passing information "
                    "to the outer layer of the brain, the cortex, where long-term memories are stored. In rats that "
                    "had learned to run through a maze, the same patterns of brain cell activity seen during "
                    "learning were repeated during sleep, but several times faster.",
                    "D  Rapid eye movement (REM) sleep, the stage most associated with vivid dreams, seems to play a "
                    "different role. Rather than strengthening individual memories, it may help the brain find links "
                    "between them. In one experiment, people who were allowed a period of REM sleep were "
                    "significantly better at solving word puzzles that required them to spot hidden connections than "
                    "people who had only slept lightly or had rested while awake.",
                    "E  Not all memories benefit equally. Sleep appears to favour information that the brain judges "
                    "important for the future. When volunteers were told after a learning session that they would be "
                    "tested later, they remembered far more after sleeping than volunteers who expected no test. "
                    "Emotional memories, too, seem to be preserved more strongly than neutral ones.",
                    "F  These findings have practical consequences. Students who stay up all night before an exam "
                    "may be undermining the very learning they are trying to secure. Several schools that moved "
                    "their start times later to allow teenagers more sleep have reported improvements in attendance "
                    "and test scores, although researchers caution that other factors may also have contributed. "
                    "The old advice, it seems, has a scientific basis: when facing a hard problem, a good night's "
                    "sleep may be one of the most effective tools available.",
                ],
            },
            "groups": [
                {
                    "type": "match", "range": [14, 19],
                    "instructions": "Reading Passage 2 has six paragraphs, A–F. Choose the correct heading for each paragraph from the list of headings below.",
                    "options": [
                        "i  The kind of memories sleep protects most",
                        "ii  A traditional saying that science supports",
                        "iii  Why dreams are difficult to remember",
                        "iv  Discovering new connections while dreaming",
                        "v  Implications for education",
                        "vi  First signs that sleep improves memory",
                        "vii  How information moves during deep sleep",
                        "viii  The dangers of sleeping pills",
                    ],
                    "option_keys": ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii"],
                    "questions": [
                        {"n": 14, "text": "Paragraph A", "answer": "ii", "explain": "Paragraph A explains that the old advice to 'sleep on' a decision may be sound."},
                        {"n": 15, "text": "Paragraph B", "answer": "vi", "explain": "Paragraph B describes the 'early evidence' from the word-pair study."},
                        {"n": 16, "text": "Paragraph C", "answer": "vii", "explain": "Paragraph C describes the hippocampus passing information to the cortex during deep sleep."},
                        {"n": 17, "text": "Paragraph D", "answer": "iv", "explain": "Paragraph D says REM sleep may help the brain find links between memories."},
                        {"n": 18, "text": "Paragraph E", "answer": "i", "explain": "Paragraph E explains that sleep favours important and emotional memories."},
                        {"n": 19, "text": "Paragraph F", "answer": "v", "explain": "Paragraph F discusses students, exams and school start times."},
                    ],
                },
                {
                    "type": "choice", "range": [20, 23],
                    "instructions": "Choose the correct letter, A, B, C or D.",
                    "questions": [
                        {"n": 20, "text": "In the word-pair study, the volunteers who slept",
                         "options": ["learned the list more quickly.", "remembered about a fifth more pairs.", "made fewer mistakes with music.", "were tested in the evening."],
                         "answer": "B", "explain": "They 'remembered around 20 per cent more pairs' — about a fifth more."},
                        {"n": 21, "text": "What did the experiment with rats show?",
                         "options": ["Rats dream about mazes they have run through.", "Brain activity from learning was repeated at a faster speed during sleep.", "Rats learn mazes more quickly after sleeping.", "The hippocampus is not active during deep sleep."],
                         "answer": "B", "explain": "'the same patterns … were repeated during sleep, but several times faster'."},
                        {"n": 22, "text": "According to paragraph D, REM sleep appears to",
                         "options": ["strengthen individual memories.", "be the stage with the least dreaming.", "help people see hidden links between ideas.", "be less useful than resting while awake."],
                         "answer": "C", "explain": "People with REM sleep were better at puzzles requiring them 'to spot hidden connections'."},
                        {"n": 23, "text": "What does the writer say about later school start times?",
                         "options": ["They have been proved to raise test scores.", "They were introduced because of the word-pair study.", "Some schools reported benefits, but other causes are possible.", "Teenagers did not use the extra time to sleep."],
                         "answer": "C", "explain": "Schools 'reported improvements', but 'other factors may also have contributed'."},
                    ],
                },
                {
                    "type": "gap", "range": [24, 26],
                    "instructions": "Complete the summary below. Choose NO MORE THAN TWO WORDS from the passage for each answer.",
                    "title": "Which memories does sleep keep?",
                    "lines": [
                        "Sleep does not treat all memories in the same way. Volunteers who expected a [[24]] after "
                        "learning remembered much more after sleep than those who did not. Memories with an "
                        "[[25]] content are also kept better than neutral ones. In deep sleep, memories pass from "
                        "the hippocampus to the [[26]], where long-term memories are stored.",
                    ],
                    "answers": {"24": ["test", "later test"], "25": ["emotional"], "26": ["cortex", "the cortex"]},
                    "explain": {
                        "24": "'When volunteers were told … that they would be tested later'.",
                        "25": "'Emotional memories, too, seem to be preserved more strongly than neutral ones'.",
                        "26": "'passing information to the outer layer of the brain, the cortex, where long-term memories are stored'.",
                    },
                },
            ],
        },
        {
            "title": "Part 3",
            "instructions": "You should spend about 20 minutes on Questions 27–40, which are based on Reading Passage 3 below.",
            "passage": {
                "title": "The economics of repair",
                "paragraphs": [
                    "When a washing machine, a phone or a laptop breaks down, most people in wealthy countries now "
                    "face a familiar calculation: is it worth fixing, or would it be cheaper to buy a new one? "
                    "Increasingly, the answer is the second. Over the past forty years, the price of many "
                    "manufactured goods has fallen sharply in real terms, while the cost of labour — and therefore "
                    "of repair — has risen. A repair that once cost a tenth of the price of a new machine may now "
                    "cost half.",
                    "In my view, this calculation is misleading, because it leaves out costs that are paid by "
                    "someone else. Every discarded device represents materials that were mined, processed and "
                    "shipped, and much of it ends up in landfill or is exported to countries with weak "
                    "environmental rules. The economist Laura Brennan has estimated that if these environmental "
                    "costs were included in the price of new electronics, repair would be the cheaper option in "
                    "more than half of all cases.",
                    "Manufacturers are not blameless either. Products are often designed in ways that make repair "
                    "difficult: batteries are glued in place, screws require special tools, and spare parts are "
                    "sold only to approved technicians, if at all. Some companies argue that these choices make "
                    "products thinner, lighter or more water-resistant. Those benefits are real, but I am not "
                    "persuaded that they justify devices which cannot be opened without destroying them.",
                    "There are signs that this is changing. The European Union has introduced rules requiring "
                    "makers of certain appliances to supply spare parts for up to ten years and to make repair "
                    "information available. Several US states have passed similar 'right to repair' laws. Michael "
                    "Ortiz, who runs a network of repair cafés — volunteer events where people bring broken items "
                    "to be fixed — says the laws have already made a difference: 'Five years ago, we turned away "
                    "about a third of the phones people brought in. Now it is closer to one in ten.'",
                    "Not everyone welcomes these developments. Some industry representatives warn that "
                    "independent repairers may use poor-quality parts, creating safety risks, and that "
                    "manufacturers will pass the costs of the new rules on to consumers. Sarah Lindqvist, who "
                    "advises a group of electronics companies, argues that recycling is a better solution: "
                    "'Modern recycling can recover most of the valuable metals in a phone. That is more realistic "
                    "than expecting every customer to repair an old device.'",
                    "Recycling certainly has a place, but it should be the last resort rather than the first. "
                    "Recovering metals still requires large amounts of energy, and many components cannot be "
                    "recycled at all. A product that is repaired and used for another five years avoids most of "
                    "these costs entirely.",
                    "The deeper challenge may be cultural. For many consumers, a new phone is not only a tool but a "
                    "symbol of status. Daniel Okafor, a sociologist who studies consumer behaviour, points out that "
                    "people often replace devices that still work perfectly well. 'Repair laws help those who want "
                    "to keep a product,' he says, 'but they do little for those who simply want something new.' "
                    "Changing that attitude, I suspect, will take far longer than changing the law.",
                ],
            },
            "groups": [
                {
                    "type": "ynng", "range": [27, 31],
                    "instructions": "Do the following statements agree with the claims of the writer in Reading Passage 3? "
                                    "Write YES if the statement agrees with the claims of the writer, NO if the "
                                    "statement contradicts the claims of the writer, NOT GIVEN if it is impossible to "
                                    "say what the writer thinks about this.",
                    "questions": [
                        {"n": 27, "text": "The usual comparison between the cost of repair and of a new product is incomplete.",
                         "answer": "YES", "explain": "'this calculation is misleading, because it leaves out costs that are paid by someone else'."},
                        {"n": 28, "text": "Thinner and lighter designs bring no real advantages to users.",
                         "answer": "NO", "explain": "The writer says 'Those benefits are real'."},
                        {"n": 29, "text": "The European Union's rules should be extended to all electronic products.",
                         "answer": "NOT GIVEN", "explain": "The writer describes the EU rules but gives no view on extending them."},
                        {"n": 30, "text": "Recycling should be considered only after repair is no longer possible.",
                         "answer": "YES", "explain": "Recycling 'should be the last resort rather than the first'."},
                        {"n": 31, "text": "Consumer attitudes towards new products are likely to change quickly.",
                         "answer": "NO", "explain": "'Changing that attitude, I suspect, will take far longer than changing the law'."},
                    ],
                },
                {
                    "type": "match", "range": [32, 36],
                    "instructions": "Look at the following statements and the list of people below. Match each statement with the correct person, A, B, C or D. You may use any letter more than once.",
                    "options": ["A  Laura Brennan", "B  Michael Ortiz", "C  Sarah Lindqvist", "D  Daniel Okafor"],
                    "option_keys": ["A", "B", "C", "D"],
                    "questions": [
                        {"n": 32, "text": "Repair laws benefit only people who already want to keep their devices.", "answer": "D",
                         "explain": "Okafor: 'Repair laws help those who want to keep a product … but they do little for those who simply want something new.'"},
                        {"n": 33, "text": "Including hidden costs would make repair cheaper in most cases.", "answer": "A",
                         "explain": "Brennan estimated repair would be cheaper 'in more than half of all cases'."},
                        {"n": 34, "text": "Fewer phones are now impossible to fix than in the past.", "answer": "B",
                         "explain": "Ortiz: 'we turned away about a third … Now it is closer to one in ten.'"},
                        {"n": 35, "text": "Recovering materials is a more practical goal than widespread repair.", "answer": "C",
                         "explain": "Lindqvist: recycling 'is more realistic than expecting every customer to repair'."},
                        {"n": 36, "text": "People frequently replace products that are not broken.", "answer": "D",
                         "explain": "Okafor 'points out that people often replace devices that still work perfectly well'."},
                    ],
                },
                {
                    "type": "choice", "range": [37, 40],
                    "instructions": "Choose the correct letter, A, B, C or D.",
                    "questions": [
                        {"n": 37, "text": "According to the first paragraph, repair has become less attractive because",
                         "options": ["repairers are harder to find.", "new goods are cheaper and labour more expensive.", "machines break down more often.", "consumers prefer new designs."],
                         "answer": "B", "explain": "Goods' prices 'have fallen sharply in real terms, while the cost of labour … has risen'."},
                        {"n": 38, "text": "Which design choice is NOT mentioned as making repair difficult?",
                         "options": ["glued batteries", "special screws", "limited spare parts", "plastic cases"],
                         "answer": "D", "explain": "Batteries, screws and spare parts are mentioned; plastic cases are not."},
                        {"n": 39, "text": "What concern do some industry representatives raise?",
                         "options": ["Independent repair may be unsafe.", "Repair cafés charge too much.", "Spare parts will run out.", "Recycling is too expensive."],
                         "answer": "A", "explain": "They warn independent repairers 'may use poor-quality parts, creating safety risks'."},
                        {"n": 40, "text": "What is the writer's main purpose in the passage?",
                         "options": ["to describe how repair cafés work", "to argue that repair deserves more support", "to compare recycling methods", "to explain why phones break"],
                         "answer": "B", "explain": "Throughout, the writer argues that the full costs favour repair and criticises barriers to it."},
                    ],
                },
            ],
        },
    ],
}

# The recordings are these scripts read by the Kokoro voices; make them again when a script changes. voice: 0 = female,
# 1 = male, 2 = second female. audio_start: where the talk begins, after the announcement and the reading time.
LISTENING_1 = {
    "slug": "academic-listening-1", "skill": "listening", "title": "Listening — Test 1", "minutes": 30,
    "parts": [
        {
            "title": "Part 1",
            "instructions": "Questions 1–10. Complete the form below. Write ONE WORD AND/OR A NUMBER for each answer.",
            "audio_url": "/audio/exam/listening-1-part1.mp3", "audio_start": 26.2,
            "script": [
                (0, "Good morning, Riverside Community Kitchen. How can I help you?"),
                (1, "Hello. I saw a poster about your evening cookery courses and I'd like to book a place."),
                (0, "Of course. Can I take your name first?"),
                (1, "Yes, it's Daniel Hartley. That's H-A-R-T-L-E-Y."),
                (0, "Thank you, Mr Hartley. And which course are you interested in? We have Italian, Thai and baking at the moment."),
                (1, "I was thinking of Thai. I've never cooked it before."),
                (0, "Lovely. The Thai course runs on Wednesday evenings. It used to be on Tuesdays, but we moved it this term."),
                (1, "Wednesday is fine. What time does it start?"),
                (0, "Seven o'clock, and it finishes at half past nine."),
                (1, "And how many weeks is it?"),
                (0, "It's eight weeks in total, starting on the twelfth of March."),
                (1, "Great. How much does it cost?"),
                (0, "The full price is one hundred and twenty pounds, but it's ninety-five if you're a student or over sixty."),
                (1, "I'm not either, so the full price. Does that include the ingredients?"),
                (0, "Yes, all ingredients are included. You just need to bring an apron and a container to take your food home."),
                (1, "A container — that's a good idea. Where exactly are the classes held?"),
                (0, "In our new building on Mill Lane, number forty-two. The entrance is round the back, next to the car park."),
                (1, "Can I park there?"),
                (0, "Yes, parking is free after six. Now, could I have a phone number?"),
                (1, "It's 07936 418 552."),
                (0, "Thank you. And do you have any food allergies we should know about?"),
                (1, "Yes, actually — I'm allergic to peanuts."),
                (0, "That's important for Thai food. I'll make a note and the teacher will prepare an alternative for you. Finally, how did you hear about us?"),
                (1, "I saw the poster in the library."),
                (0, "Perfect. You're booked in, Mr Hartley. We'll see you in March."),
            ],
            "groups": [
                {
                    "type": "gap", "range": [1, 10], "title": "Riverside Community Kitchen — Course booking form",
                    "instructions": "Write ONE WORD AND/OR A NUMBER for each answer.",
                    "lines": [
                        "Name: Daniel [[1]]",
                        "Course: [[2]] cookery",
                        "Day: [[3]] evenings, 7.00–9.30 pm",
                        "Length of course: [[4]] weeks",
                        "Price: £[[5]]",
                        "Bring: an apron and a [[6]]",
                        "Address: [[7]] Mill Lane (entrance next to the car park)",
                        "Parking: free after [[8]] pm",
                        "Allergy: [[9]]",
                        "Heard about the course from: a poster in the [[10]]",
                    ],
                    "answers": {
                        "1": ["hartley"], "2": ["thai"], "3": ["wednesday", "wednesdays"], "4": ["8", "eight"],
                        "5": ["120", "one hundred and twenty"], "6": ["container"], "7": ["42", "forty-two", "forty two"],
                        "8": ["6", "six", "6 pm", "6pm"], "9": ["peanuts", "peanut", "peanut allergy"], "10": ["library"],
                    },
                    "explain": {
                        "1": "He spells it: H-A-R-T-L-E-Y.", "2": "'I was thinking of Thai.'",
                        "3": "It moved from Tuesdays to Wednesday evenings.", "4": "'It's eight weeks in total.'",
                        "5": "He pays the full price, £120 (£95 is only for students and over-sixties).",
                        "6": "'bring an apron and a container'.", "7": "'on Mill Lane, number forty-two'.",
                        "8": "'parking is free after six'.", "9": "'I'm allergic to peanuts.'",
                        "10": "'I saw the poster in the library.'",
                    },
                },
            ],
        },
        {
            "title": "Part 2",
            "instructions": "Questions 11–20.",
            "audio_url": "/audio/exam/listening-1-part2.mp3", "audio_start": 26.7,
            "script": [
                (2, "Good afternoon, everyone, and welcome to Hollins Park. My name is Grace and I manage the park for "
                    "the city council. As you know, the park has been closed for eighteen months for renovation, and "
                    "this weekend we're finally reopening. Before you explore, let me tell you a little about what has changed."),
                (2, "The renovation cost just over two million pounds. Most of the money came from a national heritage "
                    "fund, with the rest raised by local residents through events and donations — and I'd like to thank "
                    "many of you here for that."),
                (2, "The biggest single change is the lake. Over the years it had become very shallow and full of weeds, "
                    "so it has been completely drained and cleaned. We've also added a new boardwalk around the north "
                    "side so that visitors can get closer to the water birds without disturbing them."),
                (2, "The park is now open from seven in the morning until nine at night in summer. In winter it closes "
                    "at dusk. Dogs are welcome, but please keep them on a lead near the lake and in the children's area."),
                (2, "Now, the old café was one of the things people complained about most, so I'm pleased to say we've "
                    "rebuilt it completely. It's run by a local social enterprise that trains young people for jobs in "
                    "catering, and all the profits go back into the park."),
                (2, "Let me now go through the main areas of the park. If you look at your leaflet, you'll see the park "
                    "is divided into several zones."),
                (2, "The old bandstand has been restored to its original Victorian design, and from next month it will "
                    "host free concerts every Sunday afternoon."),
                (2, "The rose garden is where you'll find our new sensory trail. It has plants chosen for their scent "
                    "and texture, and it's been designed particularly with visually impaired visitors in mind."),
                (2, "The playground has been completely replaced. The new equipment is made from recycled materials, "
                    "and there's a separate section for children under five."),
                (2, "In the meadow, we've stopped cutting the grass regularly. Instead, we've sown wildflowers to "
                    "attract bees and butterflies, so please keep to the mown paths there."),
                (2, "And finally, the old greenhouse is now a learning centre. Local schools will use it during the week, "
                    "and at weekends it hosts gardening workshops that anyone can book."),
                (2, "Right, are there any questions before we start the tour?"),
            ],
            "groups": [
                {
                    "type": "choice", "range": [11, 15], "instructions": "Choose the correct letter, A, B or C.",
                    "questions": [
                        {"n": 11, "text": "How long was the park closed?", "options": ["six months", "twelve months", "eighteen months"],
                         "answer": "C", "explain": "'the park has been closed for eighteen months'."},
                        {"n": 12, "text": "Most of the money for the renovation came from", "options": ["the city council.", "a national fund.", "local residents."],
                         "answer": "B", "explain": "'Most of the money came from a national heritage fund'."},
                        {"n": 13, "text": "What has been added at the lake?", "options": ["a boardwalk", "a boat-hire centre", "a bird-watching tower"],
                         "answer": "A", "explain": "'we've also added a new boardwalk around the north side'."},
                        {"n": 14, "text": "Dogs must be kept on a lead", "options": ["everywhere in the park.", "near the lake and children's area.", "only in winter."],
                         "answer": "B", "explain": "'keep them on a lead near the lake and in the children's area'."},
                        {"n": 15, "text": "What is special about the new café?", "options": ["It is run by the council.", "It trains young people.", "It only sells local food."],
                         "answer": "B", "explain": "'a local social enterprise that trains young people for jobs in catering'."},
                    ],
                },
                {
                    "type": "match", "range": [16, 20],
                    "instructions": "What is new in each area of the park? Choose FIVE answers from the list and write the correct letter, A–G, next to Questions 16–20.",
                    "options": ["A  weekly free events", "B  a trail for visitors with sight problems", "C  a café terrace",
                                "D  equipment made from recycled materials", "E  flowers for insects", "F  courses open to the public", "G  a picnic area"],
                    "option_keys": ["A", "B", "C", "D", "E", "F", "G"],
                    "questions": [
                        {"n": 16, "text": "Bandstand", "answer": "A", "explain": "'free concerts every Sunday afternoon'."},
                        {"n": 17, "text": "Rose garden", "answer": "B", "explain": "The sensory trail is 'designed particularly with visually impaired visitors in mind'."},
                        {"n": 18, "text": "Playground", "answer": "D", "explain": "'The new equipment is made from recycled materials'."},
                        {"n": 19, "text": "Meadow", "answer": "E", "explain": "'wildflowers to attract bees and butterflies'."},
                        {"n": 20, "text": "Greenhouse", "answer": "F", "explain": "'gardening workshops that anyone can book'."},
                    ],
                },
            ],
        },
        {
            "title": "Part 3",
            "instructions": "Questions 21–30.",
            "audio_url": "/audio/exam/listening-1-part3.mp3", "audio_start": 26.8,
            "script": [
                (0, "Hi Tom. Have you had a chance to look at the survey results for our food waste project?"),
                (1, "Yes, I went through them last night. We got a hundred and forty responses in the end, which is more than I expected."),
                (0, "That's great. I was worried we'd only get about fifty."),
                (1, "So the main finding is that most households throw away fruit and vegetables more than anything else. Bread came second."),
                (0, "That matches the national figures. What surprised me was the reason people gave."),
                (1, "You mean buying too much?"),
                (0, "No, I expected that. I mean that so many people said they didn't understand the dates on packaging. Nearly half confused 'best before' with 'use by'."),
                (1, "Right. So that should be a big part of our presentation."),
                (0, "Definitely. Now, our tutor suggested we compare our results with another group. Do you think that's worth doing?"),
                (1, "I'm not sure. Their survey asked different questions, so the comparison might not be very meaningful."),
                (0, "True. Let's mention it briefly but not spend much time on it."),
                (1, "OK. For the presentation itself, I think we should open with a striking statistic rather than an introduction about us."),
                (0, "Good idea. And for the visuals — charts or photos?"),
                (1, "Charts for the survey data, but maybe one photo of a full bin at the start to grab attention."),
                (0, "Perfect. Now, we also need to discuss the solutions we looked at. Let's go through them. What did you think of meal-planning apps?"),
                (1, "They work well, but only for people who are already organised. Most of the people we surveyed said they'd tried one and stopped after a week."),
                (0, "And smaller packaging?"),
                (1, "That's popular with people living alone, but it creates more plastic, so it's not really a solution environmentally."),
                (0, "What about the community fridge idea?"),
                (1, "I really like it. Local shops leave food that's close to its date, and anyone can take it. It reduces waste and helps people on low incomes."),
                (0, "I agree, and it's cheap to set up. What about clearer date labels?"),
                (1, "That's the one with the most potential, given our findings, but it depends on supermarkets and the government, not individuals."),
                (0, "And composting?"),
                (1, "It's good for the garden, but it doesn't actually prevent waste — the food is still thrown away, just in a better place."),
                (0, "OK, that gives us a good structure. Shall we meet on Thursday to practise?"),
                (1, "Thursday works."),
            ],
            "groups": [
                {
                    "type": "choice", "range": [21, 25], "instructions": "Choose the correct letter, A, B or C.",
                    "questions": [
                        {"n": 21, "text": "How many responses did the survey receive?", "options": ["50", "104", "140"],
                         "answer": "C", "explain": "'We got a hundred and forty responses'."},
                        {"n": 22, "text": "Which food did households throw away most?", "options": ["bread", "fruit and vegetables", "dairy products"],
                         "answer": "B", "explain": "'most households throw away fruit and vegetables more than anything else'."},
                        {"n": 23, "text": "What surprised the woman about the results?", "options": ["how much food people bought", "people's confusion about date labels", "how little bread was wasted"],
                         "answer": "B", "explain": "'Nearly half confused \"best before\" with \"use by\"'."},
                        {"n": 24, "text": "What do they decide about comparing results with another group?", "options": ["to do it in detail", "to mention it only briefly", "to leave it out completely"],
                         "answer": "B", "explain": "'Let's mention it briefly but not spend much time on it.'"},
                        {"n": 25, "text": "How will they begin the presentation?", "options": ["with a statistic", "by introducing themselves", "with a chart"],
                         "answer": "A", "explain": "'open with a striking statistic rather than an introduction about us'."},
                    ],
                },
                {
                    "type": "match", "range": [26, 30],
                    "instructions": "What do the students say about each solution? Choose FIVE answers from the list and write the correct letter, A–G, next to Questions 26–30.",
                    "options": ["A  It only helps people who are already organised.", "B  It is bad for the environment in another way.",
                                "C  It also supports people with little money.", "D  It needs action from large organisations.",
                                "E  It does not stop food being thrown away.", "F  It is too expensive to introduce.", "G  It is popular with families."],
                    "option_keys": ["A", "B", "C", "D", "E", "F", "G"],
                    "questions": [
                        {"n": 26, "text": "Meal-planning apps", "answer": "A", "explain": "'They work well, but only for people who are already organised.'"},
                        {"n": 27, "text": "Smaller packaging", "answer": "B", "explain": "'it creates more plastic, so it's not really a solution environmentally'."},
                        {"n": 28, "text": "Community fridges", "answer": "C", "explain": "'It reduces waste and helps people on low incomes.'"},
                        {"n": 29, "text": "Clearer date labels", "answer": "D", "explain": "'it depends on supermarkets and the government, not individuals'."},
                        {"n": 30, "text": "Composting", "answer": "E", "explain": "'it doesn't actually prevent waste — the food is still thrown away'."},
                    ],
                },
            ],
        },
        {
            "title": "Part 4",
            "instructions": "Questions 31–40. Complete the notes below. Write ONE WORD ONLY for each answer.",
            "audio_url": "/audio/exam/listening-1-part4.mp3", "audio_start": 27.0,
            "script": [
                (1, "Today I'm going to talk about the early history of the bicycle, a machine that changed transport, "
                    "society and even fashion in the nineteenth century."),
                (1, "The first machine that we might recognise as a bicycle appeared in Germany in 1817. It was invented "
                    "by Karl von Drais and was made almost entirely of wood. It had no pedals at all: riders pushed "
                    "themselves along with their feet, rather like a child's balance bike today. It was sometimes called "
                    "the 'running machine'."),
                (1, "Interestingly, one reason for its invention may have been the weather. A volcanic eruption in "
                    "1815 caused crop failures across Europe, and many horses died or were too expensive to feed. Drais "
                    "was looking for a way to travel without them."),
                (1, "Pedals arrived in the 1860s, attached directly to the front wheel. These machines were nicknamed "
                    "'boneshakers', because their iron tyres and heavy frames made riding on cobbled streets extremely "
                    "uncomfortable."),
                (1, "To go faster, makers then enlarged the front wheel, which led to the famous high-wheeler, or "
                    "'penny-farthing', of the 1870s. Its front wheel could be up to one and a half metres across. It was "
                    "fast, but very dangerous: riders sat so high that a small stone could throw them over the "
                    "handlebars. As a result, it was ridden mainly by young, wealthy men."),
                (1, "The real breakthrough came in the 1880s with the so-called 'safety bicycle'. It had two wheels "
                    "of equal size and, crucially, a chain that drove the rear wheel. Soon afterwards, air-filled "
                    "rubber tyres were added, which made riding far more comfortable."),
                (1, "The safety bicycle had enormous social effects. Because it was affordable, it gave ordinary "
                    "workers the freedom to travel to jobs further from home. It was also important for women. "
                    "Cycling gave women a new independence, and it even changed clothing: long, heavy skirts were "
                    "impractical, and many women began wearing looser garments called bloomers."),
                (1, "Finally, the bicycle industry contributed to other technologies. Techniques developed for making "
                    "light, strong frames were later used in building the first aeroplanes — the Wright brothers, after "
                    "all, ran a bicycle shop before they flew."),
                (1, "In the next lecture, we'll look at how the bicycle is shaping cities today."),
            ],
            "groups": [
                {
                    "type": "gap", "range": [31, 40], "title": "The early history of the bicycle",
                    "instructions": "Write ONE WORD ONLY for each answer.",
                    "lines": [
                        "The 'running machine' (1817)",
                        "• invented in Germany; frame made mostly of [[31]]",
                        "• had no [[32]] — riders pushed with their feet",
                        "• may have been invented because many [[33]] had died after crop failures",
                        "The 'boneshaker' (1860s)",
                        "• uncomfortable because of its [[34]] tyres and heavy frame",
                        "The high-wheeler (1870s)",
                        "• fast but [[35]]; ridden mostly by young, rich men",
                        "The safety bicycle (1880s)",
                        "• wheels of equal size and a [[36]] driving the back wheel",
                        "• later given air-filled [[37]] tyres",
                        "Social effects",
                        "• allowed [[38]] to travel to jobs further away",
                        "• gave women independence and changed [[39]]",
                        "• frame-building techniques were later used for [[40]]",
                    ],
                    "answers": {
                        "31": ["wood"], "32": ["pedals"], "33": ["horses"], "34": ["iron"], "35": ["dangerous"],
                        "36": ["chain"], "37": ["rubber"], "38": ["workers"], "39": ["clothing", "clothes", "fashion"],
                        "40": ["aeroplanes", "airplanes", "planes"],
                    },
                    "explain": {
                        "31": "'made almost entirely of wood'.", "32": "'It had no pedals at all'.",
                        "33": "'many horses died or were too expensive to feed'.", "34": "'their iron tyres and heavy frames'.",
                        "35": "'It was fast, but very dangerous'.", "36": "'a chain that drove the rear wheel'.",
                        "37": "'air-filled rubber tyres were added'.", "38": "'it gave ordinary workers the freedom to travel to jobs further from home'.",
                        "39": "'it even changed clothing'.", "40": "'later used in building the first aeroplanes'.",
                    },
                },
            ],
        },
    ],
}

WRITING_1 = {
    "slug": "academic-writing-1", "skill": "writing", "title": "Academic Writing — Test 1", "minutes": 60,
    "tasks": ["t1-water-use", "t2-online-shopping"],
}

TESTS = [LISTENING_1, READING_1, WRITING_1]
BY_SLUG = {t["slug"]: t for t in TESTS}

# Approximate raw-score to band conversion published for practice materials (Academic Reading and Listening).
_READING_BANDS = [(39, 9), (37, 8.5), (35, 8), (33, 7.5), (30, 7), (27, 6.5), (23, 6), (19, 5.5), (15, 5),
                  (13, 4.5), (10, 4), (8, 3.5), (6, 3), (4, 2.5), (2, 2), (1, 1), (0, 0)]
_LISTENING_BANDS = [(39, 9), (37, 8.5), (35, 8), (32, 7.5), (30, 7), (26, 6.5), (23, 6), (18, 5.5), (16, 5),
                    (13, 4.5), (11, 4), (8, 3.5), (6, 3), (4, 2.5), (2, 2), (1, 1), (0, 0)]


def band_for(skill: str, score: int) -> float:
    table = _READING_BANDS if skill == "reading" else _LISTENING_BANDS
    return next(b for floor, b in table if score >= floor)
