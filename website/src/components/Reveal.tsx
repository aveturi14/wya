// A headline whose words rise one after another. Screen readers get the plain line.
export default function Words({ text, from = 0 }: { text: string; from?: number }) {
  return (
    <>
      {text.split(" ").map((word, i) => (
        <span key={i}>
          <span className="w">
            <span style={{ "--d": from + i } as React.CSSProperties}>{word}</span>
          </span>{" "}
        </span>
      ))}
    </>
  );
}
