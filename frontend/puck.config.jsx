"use client";

export const puckConfig = {
  components: {
    HeadingBlock: {
      fields: {
        title: { type: "text" },
        subtitle: { type: "textarea" },
        align: {
          type: "select",
          options: [
            { label: "Left", value: "text-start" },
            { label: "Center", value: "text-center" },
            { label: "Right", value: "text-end" },
          ],
        },
        buttonText: { type: "text" },
        buttonLink: { type: "text" },
      },
      defaultProps: {
        title: "Welcome to PromptToInvoice",
        subtitle: "Create and manage invoices in seconds.",
        align: "text-center",
        buttonText: "Get Started",
        buttonLink: "/login",
      },
      render: ({ title, subtitle, align, buttonText, buttonLink }) => (
        <section className={`py-5 px-3 bg-white border-bottom ${align}`}>
          <div className="container">
            <h1 className="fw-bold display-5 mb-3">{title}</h1>
            <p className="text-muted fs-5 mb-4">{subtitle}</p>
            {buttonText && (
              <a href={buttonLink || "#"} className="btn btn-primary btn-lg px-4">
                {buttonText}
              </a>
            )}
          </div>
        </section>
      ),
    },
    FeatureCard: {
      fields: {
        heading: { type: "text" },
        description: { type: "textarea" },
        bgColor: {
          type: "select",
          options: [
            { label: "White", value: "bg-white" },
            { label: "Light Gray", value: "bg-light" },
            { label: "Primary Subtle", value: "bg-primary-subtle" },
          ],
        },
      },
      defaultProps: {
        heading: "Fast Invoicing",
        description: "Multi-currency support, decimal prices, and clean PDF prints.",
        bgColor: "bg-light",
      },
      render: ({ heading, description, bgColor }) => (
        <div className={`card border-0 shadow-sm my-3 mx-auto ${bgColor}`} style={{ maxWidth: 960 }}>
          <div className="card-body p-4">
            <h4 className="fw-semibold mb-2">{heading}</h4>
            <p className="text-muted mb-0">{description}</p>
          </div>
        </div>
      ),
    },
  },
};