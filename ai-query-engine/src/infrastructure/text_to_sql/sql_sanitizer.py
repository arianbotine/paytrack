import re


def contains_org_filter(sql: str) -> bool:
    return bool(
        re.search(r"organization_id\s*=\s*(?:'[^']+'|[^\s)]+)", sql, re.IGNORECASE)
    )


def extract_fenced_sql_block(content: str) -> str:
    """Extract SQL from the first markdown fenced code block in O(n) time."""
    start = content.find('```')
    if start == -1:
        return content

    body_start = start + 3
    end = content.find('```', body_start)
    if end == -1:
        return content

    inner = content[body_start:end]
    if inner[:3].lower() == 'sql' and (len(inner) == 3 or inner[3].isspace()):
        inner = inner[3:]
    return inner.strip()


def extract_select_sql(raw_output: str) -> str:
    if not raw_output:
        return ''

    content = extract_fenced_sql_block(raw_output.strip())
    select_start = re.search(r'\bSELECT\b', content, re.IGNORECASE)
    if not select_start:
        return ''

    return content[select_start.start():].strip().rstrip(';')
