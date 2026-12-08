<p align="center">
  <img src="child_table_preview/public/images/logo.png" alt="Child Table Preview" width="120" height="120" />
</p>

# Child Table Preview

Hover preview popover for Frappe and ERPNext child tables. Displays configured row fields and allows instant keyboard search across all fields on a row without opening the row form or scrolling horizontally.

## Functionality

- **Row Hover Popover**: Hovering over a configured child table row displays a floating card positioned beside the row (right, left, above, or below depending on available viewport space).
- **Live Search Across All Row Fields**: Focusing the search box on hover filters all non-layout fields on the row (both configured and unconfigured) by label, fieldname, or value. Clearing the search restores the configured default fields.
- **Image Previews**: Detects image fields (`Attach Image`, `Image`, or image files in `Attach` fields) and shows a circular image header when available plus 50x50px thumbnails inside search results. Clicking opens the image in a new tab.
- **Scroll Behavior**: Vertical mouse wheel scrolling inside the row or popover scrolls the field list first and chains back to page scrolling once the list reaches the top or bottom. Window scrolling repositions or closes the popover when the row leaves the viewport.
- **Permission and Device Checks**: Skips fields where the user lacks read permission (`permlevel`) and disables hover popovers on coarse-pointer (touch) devices and extra-small viewports, as well as when a grid row editor or modal is open.
- **Theme Support**: Styled with Frappe CSS custom properties (`--card-bg`, `--control-bg`, `--border-color`, `--text-color`, `--text-muted`) with light-theme fallbacks.

## Installation

```bash
cd $PATH_TO_YOUR_BENCH
bench get-app https://github.com/Thomaskv1999/child_table_preview
bench --site <your-site> install-app child_table_preview
bench --site <your-site> clear-cache
```

No JavaScript build step is required on the target site; desk assets are served directly via `app_include_js` and `app_include_css`.

## Configuration

1. Open **Child Table Preview Settings** from the Awesomebar.
2. Ensure **Enable Hover Preview** is checked.
3. On fresh sites where ERPNext is already installed, default rules are seeded automatically on app installation. You can also click **Load Standard Defaults** at any time to append rules for installed ERPNext tables.
4. To add or modify a rule:
   - Select the **Child Table** DocType (e.g. `Sales Invoice Item`).
   - Optionally set **Parent DocType** (e.g. `Sales Invoice`) to restrict the rule to a specific parent form, or leave it blank to match the child table across all parent DocTypes.
   - Click **Select Fields** to pick fields from a searchable list, or enter comma-separated fieldnames in **Fields to Show**.
   - Save the form. Connected tabs invalidate their cached rules automatically.

### Default Rules Seeded for ERPNext

If present on the site, rules are available for:

- `Sales Order Item` (`Sales Order`)
- `Sales Invoice Item` (`Sales Invoice`)
- `Purchase Order Item` (`Purchase Order`)
- `Quotation Item` (`Quotation`)
- `Delivery Note Item` (`Delivery Note`)
- `Purchase Receipt Item` (`Purchase Receipt`)
- `BOM Item` (`BOM`)
- `Stock Entry Detail` (`Stock Entry`)

Custom child DocTypes can be added in the same settings table.

## Compatibility and Limitations

- **Frappe Framework**: Tested on Frappe v16; uses standard Desk grid DOM selectors (`.grid-body .grid-row[data-name]`) and Frappe form APIs compatible with v15 and v16. Automated tests use `frappe.tests.IntegrationTestCase` (Frappe v15+).
- **Python**: 3.10+
- **Dependencies**: None beyond Frappe (ERPNext is optional).
- **Limitations**:
  - Hover previews are disabled on touch / mobile devices (`pointer: coarse` or `frappe.utils.is_xs()`).
  - Row data comes from the loaded form (`grid_row.doc` / `locals`), so fields not fetched onto the child row are not shown unless populated on the row object.
  - Because Frappe Desk renders child tables with `.grid-row[data-name]`, heavily customized non-standard table widgets are not targeted.

## Development

Run the integration test suite on a site where `allow_tests` is enabled:

```bash
bench --site <your-site> run-tests --app child_table_preview
```

## License

MIT. See [license.txt](license.txt).
