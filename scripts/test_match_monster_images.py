import unittest

from scripts.match_monster_images import score_products


class ProductMatchingTests(unittest.TestCase):
    def test_super_fuel_family_alias_does_not_match_another_flavour(self):
        products = [{
            'id': 'mean-green',
            'name': 'Monster Super Fuel Mean Green',
            'aliases': ['Super Fuel'],
            'productFamily': 'Hydro & Super Fuel',
        }]

        candidates = score_products({
            'names': ['Super Fuel Killer Kiwi'],
            'line': 'Super Fuel',
        }, products)

        self.assertLess(candidates[0][0], 60)

    def test_mutant_flavour_matches_specific_product_not_family_entry(self):
        products = [
            {
                'id': 'mutant-family',
                'name': 'Mutant Super Soda',
                'aliases': ['Monster Mutant'],
                'productFamily': 'Mutant',
            },
            {
                'id': 'mutant-white-lightning',
                'name': 'Mutant White Lightning',
                'aliases': [],
                'productFamily': 'Mutant & Specialty',
            },
        ]

        candidates = score_products({
            'names': ['Mutant Super Soda White Lightning'],
            'line': 'Mutant',
        }, products)

        self.assertEqual(candidates[0][3]['id'], 'mutant-white-lightning')
        self.assertEqual(candidates[0][0], 100)

    def test_m3_can_matches_can_edition_not_generic_extra_strength(self):
        products = [
            {
                'id': 'generic-extra-strength',
                'name': 'Monster Energy Extra Strength',
                'aliases': ['Extra Strength Monster'],
                'productFamily': 'Monster Energy',
            },
            {
                'id': 'm3-glass',
                'name': 'Monster Energy M3 Extra Strength (Japan — Glass Bottle)',
                'aliases': [],
                'productFamily': 'Regional / International',
            },
            {
                'id': 'm3-can',
                'name': 'Monster Energy M3 Extra Strength (Japan — Can Edition)',
                'aliases': [],
                'productFamily': 'Regional / International',
            },
        ]

        candidates = score_products({
            'names': ['M\u00b3 Extra Strength (Can)'],
            'line': 'Monster Energy (Core)',
        }, products)

        self.assertEqual(candidates[0][3]['id'], 'm3-can')
        self.assertEqual(candidates[0][0], 100)
        generic_match = next(item for item in candidates if item[3]['id'] == 'generic-extra-strength')
        self.assertLess(generic_match[0], 60)

    def test_hard_tea_name_does_not_match_rehab_tea(self):
        products = [{
            'id': 'rehab-tea-lemonade',
            'name': 'Monster Rehab Tea + Lemonade',
            'aliases': [],
            'productFamily': 'Rehab',
        }]

        candidates = score_products({
            'names': ['Nasty Beast Tea + Lemonade'],
            'line': 'Nasty Beast Hard Tea (6%)',
        }, products)

        self.assertLess(candidates[0][0], 60)


if __name__ == '__main__':
    unittest.main()
