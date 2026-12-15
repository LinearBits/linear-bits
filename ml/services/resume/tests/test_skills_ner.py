from linearml_resume.parsers import UnifiedResumeParser


def test_deterministic_skill_inference_normalizes_aliases() -> None:
    result = UnifiedResumeParser().parse(
        "Jordan Lee\n\nWORK EXPERIENCE\nPlatform Engineer | Acme Labs\n2021 - Present\n"
        "- Built services in Python using postgres and Kubernetes.\n"
        "- Maintained PostgreSQL databases."
    )

    skills = result["resume"]["skills"]
    assert {"Python", "PostgreSQL", "Kubernetes"} <= set(skills)
    assert skills.count("PostgreSQL") == 1
