import os
import sys
import pathlib

# Pin tests to the deterministic rule-based path: pre-set (empty) keys win over
# .env because load_dotenv() does not override existing environment variables.
os.environ["ANTHROPIC_API_KEY"] = ""
os.environ["GROQ_API_KEY"] = ""
os.environ["GEMINI_API_KEY"] = ""

BACKEND = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))
os.chdir(BACKEND)  # keep the relative sqlite:///./markestate.db path consistent
