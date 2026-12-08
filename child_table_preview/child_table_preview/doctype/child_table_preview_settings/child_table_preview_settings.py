# Copyright (c) 2026, Thomas K V and contributors
# For license information, please see license.txt

import frappe
from frappe import _
from frappe.model.document import Document

DEFAULT_PREVIEW_RULES = [
	{
		"child_table": "Sales Order Item",
		"parent_doctype": "Sales Order",
		"fields": "item_code, item_name, description, qty, rate, amount, warehouse",
	},
	{
		"child_table": "Sales Invoice Item",
		"parent_doctype": "Sales Invoice",
		"fields": "item_code, item_name, description, qty, rate, amount, warehouse",
	},
	{
		"child_table": "Purchase Order Item",
		"parent_doctype": "Purchase Order",
		"fields": "item_code, item_name, description, qty, rate, amount, warehouse",
	},
	{
		"child_table": "Quotation Item",
		"parent_doctype": "Quotation",
		"fields": "item_code, item_name, description, qty, rate, amount",
	},
	{
		"child_table": "Delivery Note Item",
		"parent_doctype": "Delivery Note",
		"fields": "item_code, item_name, description, qty, rate, warehouse",
	},
	{
		"child_table": "Purchase Receipt Item",
		"parent_doctype": "Purchase Receipt",
		"fields": "item_code, item_name, description, qty, rate, warehouse",
	},
	{
		"child_table": "BOM Item",
		"parent_doctype": "BOM",
		"fields": "item_code, item_name, description, qty, rate, amount",
	},
	{
		"child_table": "Stock Entry Detail",
		"parent_doctype": "Stock Entry",
		"fields": "item_code, item_name, description, qty, basic_rate, s_warehouse, t_warehouse",
	},
]


class ChildTablePreviewSettings(Document):
	def validate(self):
		seen = set()
		for rule in self.preview_rules or []:
			if rule.fields:
				fields = [f.strip() for f in rule.fields.split(",") if f.strip()]
				rule.fields = ", ".join(dict.fromkeys(fields))

			key = (rule.child_table, (rule.parent_doctype or "").strip())
			if key in seen:
				frappe.throw(
					_("Duplicate preview rule for {0} ({1}).").format(
						rule.child_table, rule.parent_doctype or _("Any Parent DocType")
					)
				)
			seen.add(key)

	def on_update(self):
		frappe.publish_realtime("child_table_preview_settings_updated", room="all", after_commit=True)


def after_install():
	"""Seed default preview rules on initial app installation."""
	doc = frappe.get_doc("Child Table Preview Settings")
	if not doc.preview_rules:
		_append_default_rules(doc)


def _append_default_rules(doc):
	existing = {
		(r.child_table, (r.parent_doctype or "").strip())
		for r in (doc.preview_rules or [])
		if r.child_table
	}

	added = 0
	for rule in DEFAULT_PREVIEW_RULES:
		key = (rule["child_table"], rule["parent_doctype"])
		if key in existing:
			continue
		if frappe.db.exists("DocType", rule["child_table"]):
			doc.append(
				"preview_rules",
				{
					"child_table": rule["child_table"],
					"parent_doctype": rule["parent_doctype"],
					"fields": rule["fields"],
					"enabled": 1,
				},
			)
			added += 1

	if added:
		doc.enabled = 1
		doc.save(ignore_permissions=True)

	return added


@frappe.whitelist()
def load_standard_defaults():
	"""Append standard ERPNext child table rules for DocTypes present on this site."""
	frappe.has_permission("Child Table Preview Settings", "write", throw=True)
	doc = frappe.get_doc("Child Table Preview Settings")
	added = _append_default_rules(doc)

	if added:
		frappe.publish_realtime("child_table_preview_settings_updated", room="all", after_commit=True)

	return {"added": added, "total": len(doc.preview_rules or [])}


@frappe.whitelist()
def get_preview_settings():
	"""Return active preview rules for desk clients."""
	doc = frappe.get_cached_doc("Child Table Preview Settings")
	if not doc.enabled:
		return []

	return [
		{
			"child_table": r.child_table,
			"parent_doctype": (r.parent_doctype or "").strip(),
			"fields": [f.strip() for f in (r.fields or "").split(",") if f.strip()],
			"enabled": r.enabled,
		}
		for r in (doc.preview_rules or [])
		if r.enabled and r.child_table
	]
