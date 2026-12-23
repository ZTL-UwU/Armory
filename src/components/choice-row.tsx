import { ComboRow } from '@gtkx/components';

export interface Choice<V extends string | number> {
  readonly value: V;
  readonly label: string;
}

export interface ChoiceRowProps<V extends string | number> {
  readonly title: string;
  readonly subtitle?: string | undefined;
  readonly choices: readonly Choice<V>[];
  readonly value: V | undefined;
  readonly sensitive?: boolean;
  readonly onChoose: (value: V) => void;
}

/** A row that picks one of a few values from a menu. */
export function ChoiceRow<V extends string | number>({
  title,
  subtitle = '',
  choices,
  value,
  sensitive = true,
  onChoose,
}: ChoiceRowProps<V>) {
  return (
    <ComboRow
      title={title}
      subtitle={subtitle}
      sensitive={sensitive}
      items={choices.map(choice => ({
        id: String(choice.value),
        value: choice.label,
      }))}
      selectedId={value === undefined
        ? undefined
        : String(value)}
      onSelectionChanged={(id) => {
        const choice = choices.find(candidate => String(candidate.value) === id);
        if (choice && choice.value !== value)
          onChoose(choice.value);
      }}
    />
  );
}
