# Copyright (c) 2026, Thomas K V and contributors
# For license information, please see license.txt

import os

import frappe
from frappe.tests import IntegrationTestCase

from child_table_preview.child_table_preview.doctype.child_table_preview_settings.child_table_preview_settings import (
	after_install,
	get_preview_settings,
	load_standard_defaults,
)


class TestChildTablePreviewSettings(IntegrationTestCase):
	def setUp(self):
		self.doc = frappe.get_doc("Child Table Preview Settings")
		self.original_enabled = self.doc.enabled
		self.original_rules = [r.as_dict() for r in (self.doc.preview_rules or [])]

	def tearDown(self):
		frappe.set_user("Administrator")
		doc = frappe.get_doc("Child Table Preview Settings")
		doc.enabled = self.original_enabled
		doc.preview_rules = []
		for r in self.original_rules:
			doc.append("preview_rules", r)
		doc.flags.ignore_permissions = True
		doc.save()

	def test_get_preview_settings(self):
		settings = get_preview_settings()
		self.assertIsInstance(settings, list)
		for rule in settings:
			self.assertIn("child_table", rule)
			self.assertIn("parent_doctype", rule)
			self.assertIn("fields", rule)
			self.assertIsInstance(rule["fields"], list)
			self.assertIn("enabled", rule)

	def test_get_preview_settings_disabled(self):
		doc = frappe.get_doc("Child Table Preview Settings")
		doc.enabled = 0
		doc.flags.ignore_permissions = True
		doc.save()

		self.assertEqual(get_preview_settings(), [])

	def test_validate_normalizes_fields_and_blocks_duplicates(self):
		doc = frappe.get_doc("Child Table Preview Settings")
		doc.enabled = 1
		doc.preview_rules = []
		doc.append(
			"preview_rules",
			{
				"child_table": "Sales Invoice Item",
				"parent_doctype": "Sales Invoice",
				"fields": "  item_code ,  item_name , , item_code, qty  ",
				"enabled": 1,
			},
		)
		doc.flags.ignore_permissions = True
		doc.save()

		settings = get_preview_settings()
		matching = [s for s in settings if s["child_table"] == "Sales Invoice Item"]
		self.assertEqual(len(matching), 1)
		self.assertEqual(matching[0]["fields"], ["item_code", "item_name", "qty"])

		doc.append(
			"preview_rules",
			{
				"child_table": "Sales Invoice Item",
				"parent_doctype": "Sales Invoice",
				"fields": "rate",
				"enabled": 1,
			},
		)
		with self.assertRaises(frappe.ValidationError):
			doc.save()

	def test_load_standard_defaults_requires_write_permission(self):
		frappe.set_user("Guest")
		with self.assertRaises(frappe.PermissionError):
			load_standard_defaults()

	def test_load_standard_defaults(self):
		res = load_standard_defaults()
		self.assertIn("added", res)
		self.assertIn("total", res)
		self.assertGreaterEqual(res["total"], 0)

		res2 = load_standard_defaults()
		self.assertEqual(res2["added"], 0)

	def test_after_install_seeds_empty_settings(self):
		doc = frappe.get_doc("Child Table Preview Settings")
		doc.preview_rules = []
		doc.flags.ignore_permissions = True
		doc.save()

		after_install()
		reloaded = frappe.get_doc("Child Table Preview Settings")
		if frappe.db.exists("DocType", "Sales Invoice Item"):
			self.assertGreater(len(reloaded.preview_rules), 0)

	def test_assets_exist(self):
		app_dir = frappe.get_app_path("child_table_preview")
		js_path = os.path.join(app_dir, "public", "js", "child_table_preview.js")
		css_path = os.path.join(app_dir, "public", "css", "child_table_preview.css")
		logo_path = os.path.join(app_dir, "public", "images", "logo.png")
		self.assertTrue(os.path.isfile(js_path))
		self.assertTrue(os.path.isfile(css_path))
		self.assertTrue(os.path.isfile(logo_path))
