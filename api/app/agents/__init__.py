"""The AI Copilot (docs/copilot-plan.md).

guard.py         the outbound filter: the only way a request reaches Groq
groq.py          the only code that talks to Groq
views.py         allowlists of what may be read for an answer
tools.py         what the model may call
chat.py          choosing the records, the turn loop, citations
instant.py       answers and summary facts without AI
requirements.py  suggested requirements from pasted text
dates.py         "next Friday" into a date, by fixed rules
store.py         consent, switches, chats and suggestions in the database
"""
