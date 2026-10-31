import { FeaturesInitialState, StartMoveForm, getFeaturesInitialState } from "./state";

import { useState } from "react";

export interface FeaturesStore {
  state: FeaturesInitialState;
  setIsSubmitting: (isSubmitting: boolean) => void;
  updateForm: <K extends keyof StartMoveForm>(key: K, value: StartMoveForm[K]) => void;
  setErrors: (errors: FeaturesInitialState["errors"]) => void;
}

const useFeaturesStore = (): FeaturesStore => {
  const [state, setState] = useState<FeaturesInitialState>(getFeaturesInitialState());

  const setIsSubmitting = (isSubmitting: boolean) =>
    setState((prev) => ({ ...prev, isSubmitting }));

  const updateForm = <K extends keyof StartMoveForm>(key: K, value: StartMoveForm[K]) =>
    setState((prev) => ({
      ...prev,
      form: { ...prev.form, [key]: value },
      errors: { ...prev.errors, [key]: undefined, form: undefined },
    }));

  const setErrors = (errors: FeaturesInitialState["errors"]) =>
    setState((prev) => ({ ...prev, errors }));

  return { state, setIsSubmitting, updateForm, setErrors };
};

export default useFeaturesStore;
