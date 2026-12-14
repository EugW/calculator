from ...template import Template, TemplateList


char_danica = TemplateList(
    stillness_amid_searing_sands_rus=Template(
        patterns=[
            (r'<br><br>', '\n'),
        ],
        sentences=[
            ['6:ignore', '150:ignore'],
            [],
            ['10:ignore', '1:ignore', '80:ignore', '2:ignore', '500:ignore'],
        ],
        results=[
            [0, 1],
            [2],
        ],
    ),
    stillness_amid_searing_sands_eng=Template(
        patterns=[
            (r'<br><br>', '\n'),
        ],
        sentences=[
            ['6:ignore'],
            ['150:ignore'],
            [],
            ['10:ignore', '1:ignore', '80:ignore', '2:ignore', '500:ignore'],
        ],
        results=[
            [0, 1, 2],
            [3],
        ],
    ),
    the_star_that_wakes_ere_dawn_breaks_rus=Template(
        patterns=[
            (r'<br>', '\n'),
        ],
        sentences=[
            ['15:ignore'],
            [],
            ['10:ignore', '1000:ignore', '40:ignore'],
            ['500:ignore', '2.5:ignore', '25:ignore'],
            ['10:ignore', '100:ignore'],
            [],
        ],
        results=[
            [0],
            [2],
            [3, 4],
        ],
    ),
    the_star_that_wakes_ere_dawn_breaks_eng=Template(
        patterns=[
            (r';<br>', '.\n'),
            (r'<br>', '\n'),
        ],
        sentences=[
            ['15:ignore'],
            [],
            ['10:ignore', '1000:ignore', '40:ignore'],
            ['2.5:ignore', '25:ignore', '500:ignore'],
            ['10:ignore', '100:ignore'],
            [],
        ],
        results=[
            [0],
            [2],
            [3, 4],
        ],
    ),
)
