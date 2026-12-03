from __future__ import annotations

import csv
import io
import zipfile
import re

REQUIRED_COLUMNS = ("Full Name", "Email", "PRN", "Department", "Academic Year", "Division")
MAX_ROWS = 5000
HEADER_KEYS = {
    "full name": "full_name", "name": "full_name", "email": "email", "prn": "prn",
    "department": "department", "academic year": "academic_year", "academic_year": "academic_year",
    "division": "division",
}


def validate_rows(parsed_rows, department_by_name, existing_prns=(), existing_emails=()):
    normalized = []
    prns, emails = {}, {}
    existing_prns = {value.casefold() for value in existing_prns}
    existing_emails = {value.casefold() for value in existing_emails}
    for row in parsed_rows:
        errors = list(row["errors"])
        values = row["values"]
        key_prn, key_email = values["prn"].casefold(), values["email"].casefold()
        if not values["full_name"]: errors.append("Full Name is required.")
        if not values["email"]: errors.append("Email is required.")
        elif not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", values["email"]): errors.append("Email format is invalid.")
        if not values["prn"]: errors.append("PRN is required.")
        if not values["academic_year"]: errors.append("Academic Year is required.")
        department = department_by_name.get(values["department"].casefold())
        if not values["department"]: errors.append("Department is required.")
        elif not department: errors.append("Department does not belong to your college or was not found.")
        if values["prn"]:
            if key_prn in prns: errors.append(f"PRN duplicates row {prns[key_prn]} in this file.")
            else: prns[key_prn] = row["row_number"]
            if key_prn in existing_prns: errors.append("PRN already exists in this college.")
        if values["email"]:
            if key_email in emails: errors.append(f"Email duplicates row {emails[key_email]} in this file.")
            else: emails[key_email] = row["row_number"]
            if key_email in existing_emails: errors.append("Email already exists in this college.")
        errors = list(dict.fromkeys(errors))
        is_invalid = any(e.endswith("required.") or "format is invalid" in e or "Department does not belong" in e for e in errors)
        normalized.append({**values, "row_number": row["row_number"], "department_id": department.id if department else None, "errors": errors, "status": "Invalid" if is_invalid else "Duplicate" if errors else "Valid"})
    return normalized


def _rows_from_grid(grid):
    grid = list(grid)
    if not grid or not any(cell is not None and str(cell).strip() for cell in grid[0]):
        raise ValueError("The spreadsheet has no header row.")
    headers = [str(cell or "").strip().casefold() for cell in grid[0]]
    mapped = [HEADER_KEYS.get(header) for header in headers]
    required = {"full_name", "email", "prn", "department", "academic_year"}
    missing = required - set(mapped)
    if missing:
        labels = {"full_name": "Full Name", "email": "Email", "prn": "PRN", "department": "Department", "academic_year": "Academic Year"}
        raise ValueError("Missing required columns: " + ", ".join(labels[k] for k in sorted(missing)))
    if len([m for m in mapped if m == "prn"]) > 1 or len([m for m in mapped if m == "email"]) > 1:
        raise ValueError("The file contains duplicate Email or PRN columns.")
    result = []
    for number, source in enumerate(grid[1:], start=2):
        cells = list(source)
        if not any(cell is not None and str(cell).strip() for cell in cells):
            continue
        values = {key: "" for key in ("full_name", "email", "prn", "department", "academic_year", "division")}
        errors = []
        for index, key in enumerate(mapped):
            if not key or index >= len(cells):
                continue
            value = cells[index]
            if key == "prn" and isinstance(value, float) and value.is_integer():
                value = str(int(value))
            values[key] = str(value if value is not None else "").strip()
            if key == "email":
                values[key] = values[key].lower()
        result.append({"row_number": number, "values": values, "errors": errors})
        if len(result) > MAX_ROWS:
            raise ValueError(f"The file exceeds the {MAX_ROWS:,} row limit.")
    if not result:
        raise ValueError("The spreadsheet contains no student records.")
    return result


def parse_file(content: bytes, suffix: str):
    if suffix == ".csv":
        if not content.strip():
            raise ValueError("The spreadsheet contains no student records.")
        try:
            text = content.decode("utf-8-sig")
        except UnicodeDecodeError as exc:
            raise ValueError("CSV files must use UTF-8 encoding.") from exc
        try:
            dialect = csv.Sniffer().sniff(text[:4096], delimiters=",;\t")
            grid = csv.reader(io.StringIO(text), dialect)
            return _rows_from_grid(grid)
        except csv.Error as exc:
            raise ValueError("The CSV file could not be parsed.") from exc
    if suffix == ".xlsx":
        if not content.startswith(b"PK"):
            raise ValueError("The file extension is .xlsx but the file is not a valid Excel workbook.")
        try:
            with zipfile.ZipFile(io.BytesIO(content)) as archive:
                if "xl/workbook.xml" not in archive.namelist():
                    raise ValueError("The uploaded file is not a valid .xlsx workbook.")
        except zipfile.BadZipFile as exc:
            raise ValueError("The uploaded file is not a valid .xlsx workbook.") from exc
        try:
            from openpyxl import load_workbook
        except ImportError as exc:
            raise ValueError("Excel import support is not installed on this server.") from exc
        try:
            book = load_workbook(io.BytesIO(content), read_only=True, data_only=True)
            sheet = book.active
            cell_rows = list(sheet.iter_rows())
            values_rows = []
            if cell_rows:
                header = [str(cell.value or "").strip().casefold() for cell in cell_rows[0]]
                prn_index = next((i for i, value in enumerate(header) if HEADER_KEYS.get(value) == "prn"), None)
                for row_index, cells in enumerate(cell_rows):
                    values = [cell.value for cell in cells]
                    if row_index == 0:
                        values_rows.append(values)
                        continue
                    if prn_index is None or prn_index >= len(cells):
                        values_rows.append(values)
                        continue
                    cell = cells[prn_index]
                    if isinstance(cell.value, (int, float)) and not isinstance(cell.value, bool) and float(cell.value).is_integer() and cell.number_format and set(cell.number_format) == {"0"}:
                        values[prn_index] = str(int(cell.value)).zfill(len(cell.number_format))
                    values_rows.append(values)
            result = _rows_from_grid(values_rows)
            book.close()
            return result
        except Exception as exc:
            if isinstance(exc, ValueError):
                raise
            raise ValueError("The Excel workbook could not be parsed.") from exc
    raise ValueError("Upload an .xlsx or .csv file.")
