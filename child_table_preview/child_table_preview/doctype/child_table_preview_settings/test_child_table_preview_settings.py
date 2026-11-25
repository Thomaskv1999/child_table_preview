# Copyright (c) 2026, Thomas K V and contributors
# For license information, please see license.txt

import os
import frappe
from frappe.tests import IntegrationTestCase
from child_table_preview.child_table_preview.doctype.child_table_preview_settings.child_table_preview_settings import (
	get_preview_settings,
	get_parent_doctype,
	load_standard_defaults,
	ensure_default_rules_if_empty,
)


class TestChildTablePreviewSettings(IntegrationTestCase):
	def setUp(self):
		self.doc = frappe.get_doc("Child Table Preview Settings")
		self.original_enabled = self.doc.enabled
		self.original_rules = [r.as_dict() for r in (self.doc.preview_rules or [])]

	def tearDown(self):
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

		settings = get_preview_settings()
		self.assertEqual(settings, [])

	def test_get_preview_settings_strips_fields(self):
		doc = frappe.get_doc("Child Table Preview Settings")
		doc.enabled = 1
		doc.preview_rules = []
		doc.append(
			"preview_rules",
			{
				"child_table": "Sales Invoice Item",
				"parent_doctype": "Sales Invoice",
				"fields": "  item_code ,  item_name , , qty  ",
				"enabled": 1,
			},
		)
		doc.flags.ignore_permissions = True
		doc.save()

		settings = get_preview_settings()
		matching = [s for s in settings if s["child_table"] == "Sales Invoice Item"]
		self.assertTrue(len(matching) > 0)
		self.assertEqual(matching[0]["fields"], ["item_code", "item_name", "qty"])

	def test_get_parent_doctype_valid(self):
		parent = get_parent_doctype("Sales Invoice Item")
		if frappe.db.exists("DocType", "Sales Invoice Item"):
			self.assertEqual(parent, "Sales Invoice")

	def test_get_parent_doctype_edge_cases(self):
		self.assertEqual(get_parent_doctype(""), "")
		self.assertEqual(get_parent_doctype(None), "")
		self.assertEqual(get_parent_doctype("NonExistentDocType_XYZ_123"), "")

	def test_load_standard_defaults(self):
		res = load_standard_defaults()
		self.assertIn("added", res)
		self.assertIn("total", res)
		self.assertGreaterEqual(res["total"], 0)

		# Calling again should not create duplicate entries for existing tables
		res2 = load_standard_defaults()
		self.assertEqual(res2["added"], 0)

	def test_ensure_default_rules_if_empty(self):
		test_doc = frappe.new_doc("Child Table Preview Settings")
		test_doc.preview_rules = []
		added = ensure_default_rules_if_empty(test_doc)
		# Should add rules if standard DocTypes exist
		if any(frappe.db.exists("DocType", r.child_table) for r in test_doc.preview_rules or []):
			self.assertTrue(added)
			self.assertGreater(len(test_doc.preview_rules), 0)

	def test_assets_exist(self):
		bench_dir = frappe.utils.get_bench_path()
		js_path = os.path.join(
			bench_dir, "apps", "child_table_preview", "child_table_preview", "public", "js", "child_table_preview.js"
		)
		css_path = os.path.join(
			bench_dir, "apps", "child_table_preview", "child_table_preview", "public", "css", "child_table_preview.css"
		)
		logo_path = os.path.join(
			bench_dir, "apps", "child_table_preview", "child_table_preview", "public", "images", "logo.png"
		)
		self.assertTrue(os.path.isfile(js_path), f"Missing JS asset: {js_path}")
		self.assertTrue(os.path.isfile(css_path), f"Missing CSS asset: {css_path}")
		self.assertTrue(os.path.isfile(logo_path), f"Missing Logo asset: {logo_path}")
		self.assertGreater(os.path.getsize(js_path), 500)
		self.assertGreater(os.path.getsize(css_path), 200)
		self.assertGreater(os.path.getsize(logo_path), 500)
