import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useReducer } from "react";
import { loadHome } from "../../application/home";
import { repository } from "../../data/repository";
import { Button } from "../../shared/Actions";
import { ErrorState, LoadingState } from "../../shared/Feedback";
import { Home } from "./Home";
import { type HomeExamples, type HomeModel, type Reading, updateHome } from "./model";

export interface Preview {
  sample: HomeModel | null;
  sampleVersion?: string;
  temporary?: { generation: string; revision: number; reading: Reading };
}

interface Props {
  examples?: HomeExamples;
  preview: Preview;
  setPreview: (value: Preview) => void;
}

export function HomeRoute(props: Props) {
  return (
    <>
      <h1 tabIndex={-1} className="sr-only">
        Home
      </h1>
      <Dashboard {...props} />
    </>
  );
}

function Dashboard({ examples, preview, setPreview }: Props) {
  const [refresh, retry] = useReducer((n) => n + 1, 0);
  const data = useLiveQuery(() => loadHome(repository), [refresh]);
  useEffect(() => {
    window.addEventListener("focus", retry);
    return () => window.removeEventListener("focus", retry);
  }, []);

  if (!data)
    return (
      <div className="my-auto mx-auto w-full max-w-md">
        {data === null ? (
          <ErrorState
            title="Can’t open local workouts"
            description="Allow site storage or reopen RepWise with a compatible version. Your data hasn’t been reset."
            action={<Button onClick={retry}>Try again</Button>}
          />
        ) : (
          <LoadingState label="Opening local workouts…" />
        )}
      </div>
    );

  const { generation, revision } = data.version;
  const { temporary } = preview;
  const versionKey = `${generation}-${revision}`;
  const sample = preview.sampleVersion === versionKey ? preview.sample : null;
  // Apply only transient preview inputs to the current database snapshot.
  const inputs =
    temporary?.generation === generation && temporary.revision === revision ? temporary : undefined;
  let model = sample ?? data.model;
  if (inputs?.reading) model = updateHome(model, { type: "weigh", reading: inputs.reading });
  return (
    <Home
      model={model}
      examples={examples}
      sample={!!sample}
      draft={sample ? undefined : data.active}
      version={data.version}
      versionKey={sample ? "sample" : versionKey}
      save={(slot) => repository.choose(slot, data.version)}
      restore={() => setPreview({ sample: null })}
      dispatch={(action) => {
        if (action.type === "preview" || sample) {
          setPreview({ sample: updateHome(model, action), sampleVersion: versionKey });
          return;
        }
        if (action.type === "weigh")
          setPreview({
            sample: null,
            temporary: {
              generation,
              revision,
              reading: action.reading,
            },
          });
      }}
    />
  );
}
