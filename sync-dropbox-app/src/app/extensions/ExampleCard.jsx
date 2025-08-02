import { Link, Button, Text, Box, Flex, hubspot } from "@hubspot/ui-extensions";

// Define the extension to be run within the Hubspot CRM
hubspot.extend(({ context, actions }) => {
  const contactId = context?.crm?.objectId;

  return (
    <Extension openIframe={actions.openIframeModal} contactId={contactId} />
  );
});
const Extension = ({ openIframe, contactId }) => {
  const handleClick = () => {
    openIframe({
      uri: `https://my-app-657f97.netlify.app?contactId=${contactId}`,
      height: 1000,
      width: 1000,
      title: "Dropbox App in an Iframe",
      flush: true,
    });
  };

  return (
    <Box>
      <Flex direction="column" align="start" gap="medium">
        <Text>
          Clicking the button will open a modal dialog with an iframe that
          displays the content at the provided URL. Get more info on how to do
          this.
          <Link href="https://developers.hubspot.com/docs/platform/create-ui-extensions#open-an-iframe-in-a-modal">
            here
          </Link>
        </Text>

        <Box>
          <Button type="submit" onClick={handleClick}>
            Click me
          </Button>
        </Box>
      </Flex>
    </Box>
  );
};
