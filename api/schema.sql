-- Photos are never stored, only the labels and the scores.
CREATE TABLE IF NOT EXISTS predictions (
    id          uuid PRIMARY KEY,
    created_at  timestamptz NOT NULL DEFAULT now(),
    top_label   text NOT NULL,
    top_score   real NOT NULL,
    results     jsonb NOT NULL,
    model_ms    integer NOT NULL,
    correct     boolean              -- NULL until the visitor rates it
);
CREATE INDEX IF NOT EXISTS predictions_created_at ON predictions (created_at);
