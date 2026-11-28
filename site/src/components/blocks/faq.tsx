import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { links } from "@/lib/links";

const questions = [
  {
    question: "Can I keep some sections private?",
    answer: (
      <>
        Yes, from v0.3. The published file holds only the sections you mark public. The rest
        is served from a protected address, one approved request at a time. A harness still on
        v0.2 publishes everything, so migrate it first.{" "}
        <a href={links.security} className="text-foreground underline underline-offset-4">
          Read the details
        </a>
        .
      </>
    ),
  },
  {
    question: "Do I need a particular company's software to use a harness?",
    answer:
      "No. The specification is open under the Apache License 2.0, and nothing in it needs any one company's software or accounts. It is maintained independently, and no company owns or sponsors it.",
  },
  {
    question: "Does OHH score or rank people?",
    answer:
      "No. From v0.3 every claim records where it came from, so a reader can tell a self-declared skill from an attested one. The standard labels the evidence and never turns it into a score or a ranking.",
  },
  {
    question: "How do AI agents use a harness?",
    answer:
      "They read the public file like anyone else. From v0.3, an agent requests a protected section like any other requester, and must say it's an agent and who it acts for. Your own agent can approve routine requests for you, but never private sections. The early draft for v0.5 goes further: agents on both sides reveal more in stages, each unlocked by what the other side has shown.",
  },
  {
    question: "Can students have a harness?",
    answer:
      "No. Harnesses are for people aged 18 or over, and OHH isn't designed for school students' records. Those belong with the schools responsible for them.",
  },
  {
    question: "How are changes to the specification decided?",
    answer: (
      <>
        Anyone can open an issue. Breaking changes need a written proposal that stays open for
        comment for at least 14 days.{" "}
        <a href={links.governance} className="text-foreground underline underline-offset-4">
          Read the governance
        </a>
        .
      </>
    ),
  },
];

export const FAQ = () => {
  return (
    <section id="faq" className="pb-28 lg:pb-32">
      <div className="container max-w-5xl">
        <div className="mx-auto grid gap-16 lg:grid-cols-2">
          <div className="space-y-4">
            <h2 className="text-2xl tracking-tight md:text-4xl lg:text-5xl">Questions</h2>
            <p className="text-muted-foreground max-w-md leading-snug">
              Something not covered here?{" "}
              <a href={links.issues} className="underline underline-offset-4">
                Open an issue on GitHub
              </a>
              .
            </p>
          </div>

          <Accordion type="single" collapsible className="w-full border-t">
            {questions.map((item, i) => (
              <AccordionItem key={item.question} value={`q-${i}`}>
                <AccordionTrigger className="text-base">{item.question}</AccordionTrigger>
                <AccordionContent className="text-muted-foreground leading-relaxed">
                  {item.answer}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
      </div>
    </section>
  );
};
